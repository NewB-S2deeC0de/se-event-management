# ERD cơ sở dữ liệu WMS

```mermaid
erDiagram
    USERS ||--o{ WORKSHOPS : manages
    USERS ||--o{ REGISTRATIONS : registers
    USERS o|--o{ REGISTRATIONS : checks_in
    WORKSHOPS ||--o{ REGISTRATIONS : receives
    REGISTRATIONS ||--o| WAITING_LIST : has_queue_entry

    USERS {
        uuid id PK, FK "auth.users.id"
        text full_name
        text role
        text student_code UK
        text faculty_name
        timestamptz created_at
        timestamptz updated_at
    }

    WORKSHOPS {
        bigint id PK
        uuid organizer_id FK
        text organizing_unit
        text title
        text description
        text location
        text eligibility_notes
        integer capacity
        integer confirmed_count
        text status
        boolean registration_enabled
        timestamptz registration_opens_at
        timestamptz registration_closes_at
        timestamptz starts_at
        timestamptz ends_at
        timestamptz created_at
        timestamptz updated_at
        text speaker
        text category
        text banner_path
    }

    REGISTRATIONS {
        bigint id PK
        uuid user_id FK
        bigint workshop_id FK
        text status
        timestamptz checked_in_at
        uuid checked_in_by FK
        timestamptz created_at
        timestamptz updated_at
        uuid idempotency_key
        boolean request_accept_waitlist
        timestamptz confirmed_at
        timestamptz cancelled_at
        text cancellation_reason
    }

    WAITING_LIST {
        bigint id PK
        bigint registration_id FK, UK
        bigint workshop_id FK
        timestamptz joined_at
    }
```

- `users.student_code` và `faculty_name` có thể để trống. `student_code` duy nhất khi có giá trị.
- `workshops.category` bắt buộc. `speaker`, `organizing_unit` và `banner_path` có thể để trống.
- `workshops.confirmed_count` do trigger cập nhật cùng giao dịch với đăng ký. Ràng buộc `0 <= confirmed_count <= capacity` cũng chặn việc giảm sức chứa thấp hơn số suất đã xác nhận.
- Bộ `(user_id, workshop_id, idempotency_key)` duy nhất khi có khóa. Đăng ký qua API lưu khóa cùng lịch sử xác nhận và hủy.
- `registrations.checked_in_by` tham chiếu `users.id`. Một đăng ký đã điểm danh phải có cả thời điểm và người thực hiện, đồng thời ở trạng thái `confirmed`. Backend kiểm tra quyền điểm danh trên từng workshop.
- `waiting_list (registration_id, workshop_id)` là khóa ngoại ghép trỏ đến `registrations (id, workshop_id)`. Điều này giữ mục chờ thuộc đúng workshop. Thứ tự FIFO trong từng workshop là `joined_at, id`.

- `request_accept_waitlist` lưu boolean chuẩn hóa của lần đăng ký API thành công. Seed không key/payload giữ cả hai NULL. Legacy có key nhưng không có bằng chứng payload giữ NULL; replay không xác minh được trả 409 IDEMPOTENCY_KEY_REUSED, kể cả lượt đã hủy. Không backfill giả false/true.
- CHECK `registrations_payload_requires_key` chặn payload không có key nhưng vẫn giữ được legacy có key/thiếu payload. Routine API tương lai bắt buộc ghi cả key/payload, không dùng default để đoán consent.
- Check-in là cấu trúc dự phòng, không có endpoint v1; v1 chỉ roster/CSV. Trigger chỉ đồng bộ counter/queue, không tự promotion; Backend RPC tương lai dùng cùng routine FIFO khi hủy confirmed hợp lệ hoặc tăng capacity, không đợi sinh viên xác nhận lại.
- Quyền service_role hiện tại là baseline chuyển tiếp, chưa là RPC-only. Không đổi grants cho đến khi routine thay thế được triển khai và test. Timestamp/history CHECK chưa bổ sung khi chưa có inventory DB thực tế và policy được review.
