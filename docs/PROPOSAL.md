# Workshop Management System — Project Proposal

**NHẬP MÔN CÔNG NGHỆ PHẦN MỀM**

## MỤC LỤC

- [1. Bảng đánh giá thành viên](#1-bảng-đánh-giá-thành-viên)
- [2. Phát biểu bài toán sơ lược](#2-phát-biểu-bài-toán-sơ-lược)
- [3. Giải pháp đề xuất](#3-giải-pháp-đề-xuất)
  - [3.1. Phần mềm](#31-phần-mềm)
    - [3.1.1. Quy trình hoạt động tổng quát](#311-quy-trình-hoạt-động-tổng-quát)
    - [3.1.2. Danh sách các chức năng phần mềm](#312-danh-sách-các-chức-năng-phần-mềm)
    - [3.1.3. Kiến trúc tổng thể phần mềm](#313-kiến-trúc-tổng-thể-phần-mềm)
  - [3.2. Phần cứng](#32-phần-cứng)
- [4. Kế hoạch phát triển](#4-kế-hoạch-phát-triển)
  - [4.1. Phân tích yêu cầu](#41-phân-tích-yêu-cầu)
    - [4.1.1. Phạm vi](#411-phạm-vi)
      - [4.1.1.1. Trong phạm vi](#4111-trong-phạm-vi)
      - [4.1.1.2. Ngoài phạm vi](#4112-ngoài-phạm-vi)
      - [4.1.1.3. Môi trường và phụ thuộc](#4113-môi-trường-và-phụ-thuộc)
    - [4.1.2. Stakeholder](#412-stakeholder)
    - [4.1.3. Thu thập yêu cầu](#413-thu-thập-yêu-cầu)
      - [4.1.3.1. Kế hoạch](#4131-kế-hoạch)
      - [4.1.3.2. Bộ câu hỏi](#4132-bộ-câu-hỏi)
        - [4.1.3.2.1. Câu hỏi mở](#41321-câu-hỏi-mở)
        - [4.1.3.2.2. Câu hỏi đóng](#41322-câu-hỏi-đóng)
        - [4.1.3.2.3. Câu hỏi ngoại lệ và phi chức năng](#41323-câu-hỏi-ngoại-lệ-và-phi-chức-năng)
    - [4.1.4. Giả định và vấn đề cần xác nhận](#414-giả-định-và-vấn-đề-cần-xác-nhận)
      - [4.1.4.1. Giả định](#4141-giả-định)
      - [4.1.4.2. Các vấn đề cần xác nhận](#4142-các-vấn-đề-cần-xác-nhận)
    - [4.1.5. Catalogue yêu cầu](#415-catalogue-yêu-cầu)
      - [4.1.5.1. Yêu cầu chức năng](#4151-yêu-cầu-chức-năng)
      - [4.1.5.2. Yêu cầu phi chức năng](#4152-yêu-cầu-phi-chức-năng)
      - [4.1.5.3. Quy định nghiệp vụ](#4153-quy-định-nghiệp-vụ)
    - [4.1.6. Scenario và phương pháp kiểm thử dự kiến](#416-scenario-và-phương-pháp-kiểm-thử-dự-kiến)
      - [4.1.6.1. Scenario tiêu biểu](#4161-scenario-tiêu-biểu)
        - [4.1.6.1.1. Scenario 1: Sinh viên đăng ký workshop vào danh sách chờ](#41611-scenario-1-sinh-viên-đăng-ký-workshop-vào-danh-sách-chờ)
        - [4.1.6.1.2. Scenario 2: Sinh viên hủy đăng ký và hệ thống tự động xử lý danh sách chờ](#41612-scenario-2-sinh-viên-hủy-đăng-ký-và-hệ-thống-tự-động-xử-lý-danh-sách-chờ)
        - [4.1.6.1.3. Scenario 3: Người tổ chức tạo và mở đăng ký workshop](#41613-scenario-3-người-tổ-chức-tạo-và-mở-đăng-ký-workshop)
      - [4.1.6.2. Phương pháp kiểm thử dự kiến](#4162-phương-pháp-kiểm-thử-dự-kiến)
  - [4.2. Kế hoạch phát triển chi tiết](#42-kế-hoạch-phát-triển-chi-tiết)
    - [4.2.1. Cách thức quản lý tiến độ](#421-cách-thức-quản-lý-tiến-độ)
    - [4.2.2. Tiêu chí hoàn thành](#422-tiêu-chí-hoàn-thành)
    - [4.2.3. Quản lý rủi ro và ưu tiên](#423-quản-lý-rủi-ro-và-ưu-tiên)
- [5. Kế hoạch nhân sự & chi phí](#5-kế-hoạch-nhân-sự--chi-phí)
  - [5.1. Kế hoạch nhân sự](#51-kế-hoạch-nhân-sự)
  - [5.2. Dự toán chi phí](#52-dự-toán-chi-phí)
- [6. Đồng bộ baseline v1 ngày 14/12/2026](#6-đồng-bộ-baseline-v1-ngày-14122026)
- [7. WMS delivery coordination và interface freeze](#7-wms-delivery-coordination-và-interface-freeze)
  - [7.1. Dependency gates (Proposed; parallel development approved)](#71-dependency-gates-proposed-parallel-development-approved)
  - [7.2. Work ownership and update plan](#72-work-ownership-and-update-plan)
  - [7.3. Interface freeze checklist (before dependent implementation/integration)](#73-interface-freeze-checklist-before-dependent-implementationintegration)
  - [7.4. Issue #3 implementation freeze and dependencies](#74-issue-3-implementation-freeze-and-dependencies)


<a id="bảng-đánh-giá-thành-viên"></a>
<a id="1-bảng-đánh-giá-thành-viên"></a>

## 1. Bảng đánh giá thành viên

| MSSV | Họ Tên | % đóng góp (tối đa 100%) | Chữ ký |
| :---- | :---- | :---- | :---- |
| 24120164 | Nguyễn Thế Anh | 25% |  |
| 24120172 | Bùi Quốc Đạt | 25% |  |
| 24120469 | Chế Nguyễn Thùy Trang | 25% |  |
| 24120370 | Trần Thị Lợi | 25% |  |

<a id="phát-biểu-bài-toán-sơ-lược"></a>
<a id="2-phát-biểu-bài-toán-sơ-lược"></a>

## 2. Phát biểu bài toán sơ lược

Hiện nay, các Khoa, Câu lạc bộ và các đơn vị trong trường đại học thường xuyên tổ chức các workshop, hội thảo và hoạt động ngoại khóa nhằm cung cấp kiến thức, kỹ năng và cơ hội giao lưu cho sinh viên. Tuy nhiên, thông tin về các hoạt động này thường được đăng tải trên nhiều kênh riêng biệt như Fanpage của Khoa, Câu lạc bộ, các nhóm mạng xã hội hoặc các biểu mẫu đăng ký khác nhau. Vì không có một nơi tập trung để tra cứu, sinh viên phải chủ động theo dõi nhiều nguồn thông tin, dẫn đến việc dễ bỏ sót một workshop hoặc chỉ biết đến workshop khi thời hạn đăng ký đã gần kết thúc và số lượng đăng ký đã đủ.

Bên cạnh vấn đề tiếp cận thông tin, quá trình đăng ký và quản lý số lượng người tham gia workshop hiện tại cũng còn nhiều bất tiện. Việc đăng ký thường được thực hiện thông qua Microsoft Forms và khi số lượng đăng ký đạt giới hạn, biểu mẫu sẽ tự động đóng. Khi đó, những sinh viên chưa đăng ký kịp sẽ không còn cơ hội đăng ký thông qua biểu mẫu. Đồng thời, nếu sinh viên đã đăng ký nhưng sau đó thay đổi lịch trình và không thể tham dự, việc hủy đăng ký và chuyển suất tham dự cho sinh viên khác chưa có cơ chế thuận tiện, thống nhất.

Từ những vấn đề trên, nhóm đề xuất xây dựng **Website đăng ký Workshop và quản lý danh sách chờ**, đóng vai trò là một nền tảng tập trung để sinh viên có thể tìm kiếm, xem thông tin và đăng ký các workshop được tổ chức bởi các Khoa, Câu lạc bộ và đơn vị trong trường. Người tổ chức có thể tạo và quản lý thông tin workshop, số lượng chỗ, thời gian đăng ký và danh sách người tham gia trên cùng một hệ thống.

Điểm cốt lõi của hệ thống là cơ chế quản lý sức chứa kết hợp **danh sách chờ tự động**. Khi workshop đã đủ số lượng đăng ký, sinh viên vẫn có thể đăng ký vào danh sách chờ theo thứ tự thời gian thay vì bị từ chối hoàn toàn. Khi sinh viên chính thức hủy hợp lệ hoặc tăng sức chứa trước start, workshop chưa bị hủy, hệ thống sẽ tự động chuyển suất cho sinh viên hợp lệ đứng đầu danh sách chờ theo nguyên tắc First-In, First-Out (FIFO).

Đối với sinh viên, việc thiếu một nền tảng tập trung để theo dõi workshop và thiếu cơ chế đăng ký chờ, hủy đăng ký thuận tiện làm hạn chế cơ hội tiếp cận và tham gia các hoạt động. Vì vậy, nhóm đề xuất xây dựng website đăng ký workshop và quản lý danh sách chờ, nhằm giúp sinh viên dễ dàng tìm kiếm thông tin, chủ động hủy đăng ký khi không thể tham dự và tạo điều kiện để những sinh viên khác có nhu cầu được tiếp nhận suất còn trống.

<a id="giải-pháp-đề-xuất"></a>
<a id="3-giải-pháp-đề-xuất"></a>

## 3. Giải pháp đề xuất

<a id="phần-mềm"></a>
<a id="31-phần-mềm"></a>

### 3.1. Phần mềm

Nhóm đề xuất xây dựng **website đăng ký workshop và quản lý danh sách chờ**, cung cấp một nơi tập trung để sinh viên tra cứu, đăng ký và theo dõi trạng thái đăng ký; đồng thời hỗ trợ Ban tổ chức quản lý thông tin workshop và danh sách đăng ký.

Giải pháp kế thừa cách đăng ký trực tuyến đang được sử dụng tại trường, nhưng kết nối các bước tra cứu, đăng ký, hủy đăng ký, quản lý danh sách chờ. Nhờ đó, sinh viên dễ dàng tiếp cận và đồng thời có nhiều cơ hội hơn để tham gia workshop.

Điểm trọng tâm của website là **quản lý sức chứa kết hợp danh sách chờ theo thứ tự FIFO**. Khi workshop đã đủ chỗ, sinh viên vẫn có thể được ghi nhận trong danh sách chờ. Khi một đăng ký chính thức hủy hợp lệ hoặc tăng sức chứa, workshop chưa hủy/chưa bắt đầu, hệ thống tự động xác nhận sinh viên hợp lệ đứng đầu danh sách chờ.

Phiên bản đồ án phục vụ hai nhóm người dùng chính:

* **Sinh viên:** Tra cứu workshop, đăng ký, hủy đăng ký hoặc rời danh sách chờ và theo dõi trạng thái.  
* **Ban tổ chức:** Tạo và quản lý workshop thuộc phạm vi phụ trách, xem danh sách đăng ký và xem danh sách người tham gia và xuất CSV; điểm danh trực tuyến triển khai ở giai đoạn sau.

Các thao tác kiểm tra sức chứa, sắp xếp danh sách chờ và chuyển trạng thái được hệ thống thực hiện tự động theo quy tắc nghiệp vụ. Đây là logic xử lý của phần mềm, không phải một vai trò người dùng riêng.

<a id="quy-trình-hoạt-động-tổng-quát"></a>
<a id="311-quy-trình-hoạt-động-tổng-quát"></a>

#### 3.1.1. Quy trình hoạt động tổng quát

1. Ban tổ chức tạo workshop, nhập thông tin và xác định sức chứa, thời gian đăng ký, điều kiện tham gia.  
2. Workshop được công bố và mở đăng ký.  
3. Sinh viên tìm kiếm, xem chi tiết và thực hiện đăng ký.  
4. Hệ thống kiểm tra điều kiện:  
   * Nếu còn chỗ, ghi nhận đăng ký chính thức.  
   * Nếu đã đủ chỗ, hỏi xác nhận trước khi ghi nhận sinh viên vào danh sách chờ; từ chối thì không tạo lượt chờ.
   * Nếu đăng ký không hợp lệ, từ chối và nêu lý do.  
5. Khi sinh viên hủy đăng ký hợp lệ, hệ thống cập nhật trạng thái và xử lý người tiếp theo trong danh sách chờ nếu còn được phép bổ sung.

Cơ chế tự động bổ sung người chờ trước workshop hoạt động khi hủy suất chính thức hợp lệ hoặc tăng sức chứa. Chuyển các lượt đủ điều kiện theo FIFO đến hết suất hoặc hết người chờ đủ điều kiện, không đợi xác nhận lại; đóng cổng/hết hạn không chặn promotion trước start. Trường hợp sinh viên không đến tại thời điểm điểm danh cần có quy định riêng về thời điểm xác định vắng mặt và cách nhận người thay thế; chưa mặc định xử lý giống việc hủy đăng ký.

<a id="danh-sách-các-chức-năng-phần-mềm"></a>
<a id="312-danh-sách-các-chức-năng-phần-mềm"></a>

#### 3.1.2. Danh sách các chức năng phần mềm

| Nhu cầu | Yêu cầu |
| :---- | :---- |
| Thông tin về các workshop được đăng tải trên nhiều kênh khác nhau, khiến sinh viên khó tìm kiếm, theo dõi và cập nhật thông tin. | Hệ thống cung cấp một nền tảng tập trung để sinh viên tra cứu, tìm kiếm, lọc và xem thông tin các workshop; đồng thời hỗ trợ đăng ký và theo dõi trạng thái tham gia trên cùng một hệ thống. |
| Sau khi workshop đạt giới hạn đăng ký, việc sinh viên hủy đăng ký có thể tạo ra chỗ trống nhưng không có cơ chế hiệu quả để bổ sung người tham gia. | Hệ thống quản lý sức chứa và danh sách chờ tự động, cho phép sinh viên tiếp tục tham gia danh sách chờ khi workshop đã đủ chỗ và tự động xử lý người tiếp theo theo thứ tự khi có vị trí phù hợp. |

<a id="kiến-trúc-tổng-thể-phần-mềm"></a>
<a id="313-kiến-trúc-tổng-thể-phần-mềm"></a>

#### 3.1.3. Kiến trúc tổng thể phần mềm

Kiến trúc **Client \<-\> Server** với mô hình **Frontend \<-\> Backend \-\> Database**. 

- **Frontend \- Client:** Giao diện tương tác trực tiếp với sinh viên và ban tổ chức. Lớp này chịu trách nhiệm hiển thị thông tin sự kiện, tiếp nhận các thao tác đăng ký, hủy vé, và hiển thị trạng thái mới nhất sau khi lấy dữ liệu từ Backend. Giao tiếp bằng cách gửi các yêu cầu (HTTP Requests) và nhận dữ liệu (JSON) từ Backend thông qua RESTful API  
- **Backend \- Server:** Đóng vai trò là bộ não của hệ thống, xử lý toàn bộ logic nghiệp vụ. Chia công việc thành các module nhỏ để thực hiện bao gồm quản lý xác thực, quản lý sự kiện, quản lý đăng ký và hàng đợi. Giao tiếp bằng cách nhận API call từ Frontend, xử lý logic, và thực hiện các câu truy vấn an toàn đến Database.  
- **Database:** Lưu trữ, quản lý và truy xuất toàn bộ dữ liệu của hệ thống một cách toàn vẹn và an toàn. Thực hiện việc quản lý các bảng dữ liệu về Người dùng (Sinh viên/Ban tổ chức), sự kiện, và các trạng thái đăng ký.

<a id="phần-cứng"></a>
<a id="32-phần-cứng"></a>

### 3.2. Phần cứng

| Mục đích | Thiết bị hoặc tài nguyên |
| :---- | :---- |
| Phát triển | Máy tính cá nhân của các thành viên trong nhóm, có cấu hình đủ để chạy IDE, giả lập server môi trường local, và các công cụ quản lý cơ sở dữ liệu. |
| Kiểm thử | Các thiết bị máy tính và điện thoại di động, đa dạng kích thước màn hình, có cài đặt các trình duyệt web phổ biến, và kết nối Internet để kiểm thử giao diện Responsive và luồng nghiệp vụ. |
| Chạy thử và demo | Một máy chủ thử nghiệm để triển khai ứng dụng web, cấu hình cơ sở dữ liệu quan hệ và chạy các test case về tính năng tự động đôn danh sách chờ. |
| Triển khai qua Internet | Dịch vụ Hosting và Cloud Database phù hợp với bộ công nghệ được chọn để cung cấp môi trường vận hành thực tế đảm bảo đường dẫn truy cập ổn định cho sinh viên toàn trường. |

<a id="kế-hoạch-phát-triển"></a>
<a id="4-kế-hoạch-phát-triển"></a>

## 4. Kế hoạch phát triển

Nhóm quyết định sẽ phát triển web theo mô hình Scrum, vì: 

- Dễ dàng cắt giảm hoặc thêm các tính năng mới, Scrum cho phép điều chỉnh dễ dàng thông qua Product Backlog.   
- Scrum có cơ chế chia nhỏ công việc trong Product Backlog thành các phần nhỏ chi tiết hơn trong Sprint Backlog, giúp dễ dàng theo dõi tiến độ của thành viên nhóm.   
- Đảm bảo luôn có một phiên bản web hoàn thiện và chạy được ở cuối mỗi sprint.   
- Thường xuyên tiếp nhận và thay đổi dựa trên những luồng ý kiến từ người dùng ở cuối mỗi sprint. 

<a id="phân-tích-yêu-cầu"></a>
<a id="41-phân-tích-yêu-cầu"></a>

### 4.1. Phân tích yêu cầu

<a id="phạm-vi"></a>
<a id="411-phạm-vi"></a>

#### 4.1.1. Phạm vi

<a id="4111-trong-phạm-vi"></a>

##### 4.1.1.1. Trong phạm vi

- Hệ thống cung cấp nền tảng web tập trung cho sinh viên tra cứu, tìm kiếm, lọc và xem thông tin chi tiết các workshop.  
- Sinh viên có thể đăng ký tham gia, hủy đăng ký, và theo dõi trạng thái cá nhân (Đã xác nhận, Danh sách chờ, Đã hủy).  
- Quản lý danh sách chờ tự động: cho phép sinh viên đăng ký khi đã đủ sức chứa và tự động phân bổ suất trống cho người đứng đầu danh sách theo FIFO khi hủy chính thức hợp lệ hoặc tăng sức chứa, không cần xác nhận lại.
- Ban tổ chức có quyền tạo, chỉnh sửa thông tin, mở/đóng đăng ký, và hủy workshop thuộc phạm vi quản lý.  
- Ban tổ chức có thể xem và quản lý danh sách đăng ký chính thức, danh sách chờ và trạng thái đăng ký của sinh viên thuộc workshop trong phạm vi phụ trách.  
- Xác thực người dùng thông qua cơ chế đăng nhập được thống nhất với nhà trường; phân quyền theo vai trò và giới hạn quyền quản lý workshop.  
- Đảm bảo số lượng người được xác nhận không vượt quá sức chứa; duy trì tính nhất quán của dữ liệu trong các thao tác đăng ký, hủy đăng ký và xử lý danh sách chờ.

<a id="4112-ngoài-phạm-vi"></a>

##### 4.1.1.2. Ngoài phạm vi

- Cấp phát chứng nhận tham gia tự động cho sinh viên sau khi hoàn thành workshop.  
- Quản lý cơ sở vật chất, đặt mượn phòng học hoặc xử lý thủ tục xin phép tổ chức sự kiện của nhà trường.  
- Phát triển ứng dụng Android hoặc iOS độc lập. Sinh viên và ban tổ chức sử dụng phiên bản website responsive.  
- Tự động hủy suất hoặc chuyển người trong danh sách chờ chỉ vì sinh viên vắng mặt tại workshop.  
- Phân tích dự đoán, đề xuất workshop bằng trí tuệ nhân tạo hoặc các dashboard phân tích nâng cao.

<a id="4113-môi-trường-và-phụ-thuộc"></a>

##### 4.1.1.3. Môi trường và phụ thuộc

- Tích hợp các nền tảng hoặc hệ thống bên ngoài khác ngoài những tích hợp được nhóm thống nhất và phê duyệt trong phạm vi dự án.

- Hệ thống ưu tiên xem xét tích hợp đăng nhập bằng tài khoản Microsoft của trường nếu khả thi trong phạm vi đồ án.  
- Nếu chưa thể tích hợp, nhóm sử dụng phương án xác thực thử nghiệm được thống nhất, bảo đảm vẫn kiểm thử được chức năng và phân quyền.  
- Việc triển khai thực tế cho nhiều khoa, câu lạc bộ phụ thuộc vào sự hợp tác của các đơn vị và khả năng tiếp cận dữ liệu liên quan.

<a id="stakeholder"></a>
<a id="412-stakeholder"></a>

#### 4.1.2. Stakeholder

| ID | Stakeholder | Vai trò  | Nhu cầu | Ảnh hưởng |
| :---- | :---- | :---- | :---- | :---- |
| STK-STU | Sinh viên | User | Có một nền tảng tập trung để tra cứu, đăng ký workshop nhanh chóng; có cơ hội tham gia thông qua danh sách chờ tự động. | Là người dùng cuối đóng số lượng lớn nhất, mức độ sử dụng quyết định sự thành công của hệ thống. |
| STK-ORG | Ban tổ chức (Khoa, CLB, Đơn vị) | User | Quản lý thông tin workshop, sức chứa, danh sách đăng ký chính thức và danh sách chờ, tự động lấp đầy suất trống. | Trực tiếp tạo ra nội dung và vận hành quy trình sự kiện trên hệ thống. |
| STK-MGR | Ban Giám Hiệu / Quản lý trường | Client/Sponsor | Đảm bảo hệ thống hoạt động ổn định, minh bạch và tuân thủ các quy định bảo mật dữ liệu thông tin sinh viên của trường. | Quyết định phê duyệt dự án, cấp quyền tích hợp với hệ thống xác thực của trường. |
| STK-IT | Đơn vị CNTT hoặc quản trị hệ thống tài khoản của trường | Related system | Cung cấp thông tin cấu hình, quyền truy cập và hỗ trợ tích hợp đăng nhập Microsoft của trường khi được phê duyệt. | Cao đối với việc triển khai xác thực; vai trò này cần được xác nhận với nhà trường. |


<a id="thu-thập-yêu-cầu"></a>
<a id="413-thu-thập-yêu-cầu"></a>

#### 4.1.3. Thu thập yêu cầu

<a id="4131-kế-hoạch"></a>

##### 4.1.3.1. Kế hoạch

Nhóm dự kiến sử dụng hai kỹ thuật chính:

\- Phỏng vấn bán cấu trúc: Chuẩn bị các chủ đề và câu hỏi để trao đổi với sinh viên, đại diện ban tổ chức; làm rõ nhu cầu và những bất tiện trong quy trình hiện tại.

\- Phân tích tình huống và quy trình: Mô tả từng bước từ công bố workshop đến đăng ký, hủy đăng ký, xử lý danh sách chờ và điểm danh; xem xét cả luồng thông thường và các trường hợp ngoại lệ.

| Kỹ thuật | Đối tượng dự kiến | Thời lượng dự kiến | Vai trò thực hiện | Ghi nhận |
| :---- | :---- | :---- | :---- | :---- |
| Phỏng vấn bán cấu trúc | 1-2 đại diện ban tổ chức 3-5 sinh viên từng đăng ký workshop | 20-30 phút/ buổi | 1 thành viên phỏng vấn 1 thành viên ghi nhận | Biên bản trả lời, nhu cầu và quy tắc cần xác nhận |
| Phân tích tình huống và quy trình  | Nhóm phát triển Trao đổi thêm với ban tổ chức khi có thể | 1-2 buổi: 40-50 phút/ buổi | 1 thành viên điều phối Các thành viên cùng rà soát | Sơ đồ quy trình, danh sách ngoại lệ và tiêu chí chấp nhận |

Các số lượng và thời lượng trên là đề xuất. Nếu chưa tiếp cận được người dùng thực tế, nhóm thực hiện mô phỏng tình huống nội bộ và ghi rõ những quy tắc chưa được xác nhận.

<a id="4132-bộ-câu-hỏi"></a>

##### 4.1.3.2. Bộ câu hỏi

<a id="41321-câu-hỏi-mở"></a>

###### 4.1.3.2.1. Câu hỏi mở

1. Q-OPEN-01: Ban tổ chức hiện thực hiện những bước nào từ lúc công bố workshop đến khi tổng hợp thành danh sách người đăng ký?  
2. Q-OPEN-02: Sinh viên thường gặp khó khăn gì khi tìm thông tin, đăng ký hoặc hủy đăng ký workshop?  
3. Q-OPEN-03: Khi workshop đủ chỗ nhưng có người hủy, ban tổ chức tiếp nhận người thay thế như thế nào?  
4. Q-OPEN-04: Ban tổ chức cần xem những thông tin nào trong danh sách đăng ký và danh sách chờ?

<a id="41322-câu-hỏi-đóng"></a>

###### 4.1.3.2.2. Câu hỏi đóng

5. Q-CLOSED-01: Sinh viên có được hủy đăng ký sau thời điểm đóng đăng ký không?  
6. Q-CLOSED-02: Khi hết chỗ, hệ thống tự động đưa sinh viên vào danh sách chờ hay yêu cầu sinh viên xác nhận?  
7. Q-CLOSED-03: Khi có suất trống, người đứng đầu danh sách chờ được xác nhận tự động hay phải phản hồi lời mời?  
8. Q-CLOSED-04: Workshop có giới hạn người tham gia theo khoa hoặc đối tượng sinh viên không?  
9. Q-CLOSED-05: Ban tổ chức có cần điều chỉnh sức chứa sau khi đã mở đăng ký không?

<a id="41323-câu-hỏi-ngoại-lệ-và-phi-chức-năng"></a>

###### 4.1.3.2.3. Câu hỏi ngoại lệ và phi chức năng

10. Q-EXCEPT-01: Nếu hai sinh viên cùng đăng ký suất cuối, hệ thống cần thông báo kết quả cho người không được xác nhận như thế nào?  
11. Q-EXCEPT-02: Sau khi đóng đăng ký, hệ thống có tiếp tục bổ sung người từ danh sách chờ không?  
12. Q-EXCEPT-03: Khi workshop đổi lịch hoặc bị hủy, ban tổ chức cần thông báo cho những nhóm sinh viên nào?  
13. Q-EXCEPT-04: Nếu mất kết nối trong lúc đăng ký, sinh viên kiểm tra kết quả bằng cách nào để tránh thao tác lặp?  
14. Q-EXCEPT-06: Hệ thống cần phục vụ bao nhiêu người dùng đồng thời và dữ liệu được lưu trong bao lâu?

<a id="giả-định-và-vấn-đề-cần-xác-nhận"></a>
<a id="414-giả-định-và-vấn-đề-cần-xác-nhận"></a>

#### 4.1.4. Giả định và vấn đề cần xác nhận

<a id="4141-giả-định"></a>

##### 4.1.4.1. Giả định

* AS-01: Sinh viên có nhu cầu tìm kiếm và tham gia các workshop do các khoa, câu lạc bộ và đơn vị trong trường tổ chức, nhưng việc tiếp cận thông tin qua nhiều kênh riêng biệt có thể khiến sinh viên bỏ lỡ một số sự kiện.  
* AS-02: Các đơn vị tổ chức có thể cung cấp những thông tin cơ bản của workshop, bao gồm tên, mô tả, thời gian, địa điểm, sức chứa, đối tượng tham gia và thời hạn đăng ký.  
* AS-03: Mỗi workshop có sức chứa tối đa và một khoảng thời gian tiếp nhận đăng ký được xác định bởi ban tổ chức.  
* AS-04: Danh sách chờ được xử lý theo thứ tự đăng ký trước – được ưu tiên trước (First-In, First-Out), với điều kiện sinh viên vẫn đáp ứng các yêu cầu tham gia.  
* AS-05: Trong phạm vi đồ án, nhóm có thể triển khai và kiểm thử hệ thống trên môi trường thử nghiệm với dữ liệu workshop mẫu và tài khoản người dùng thử nghiệm.  
* AS-06: Việc triển khai thực tế cho toàn bộ các đơn vị trong trường phụ thuộc vào sự hợp tác của các đơn vị tổ chức và khả năng tích hợp các hệ thống liên quan.  
* AS-07: Thời hạn hủy đăng ký, điều kiện hủy workshop và cách xử lý các lượt đăng ký khi workshop bị hủy cần được xác nhận trước khi hoàn thiện đặc tả nghiệp vụ.

<a id="4142-các-vấn-đề-cần-xác-nhận"></a>

##### 4.1.4.2. Các vấn đề cần xác nhận

* Nhu cầu người dùng: Cần xác nhận mức độ khó khăn của sinh viên khi tìm kiếm và đăng ký workshop, cũng như những bất tiện của ban tổ chức trong quá trình quản lý danh sách người tham gia.  
* Quản lý và nguồn dữ liệu workshop: Cần xác định đối tượng được phép tạo, chỉnh sửa và công bố workshop; yêu cầu xác minh đơn vị tổ chức; đồng thời làm rõ việc nhập dữ liệu trực tiếp hay đồng bộ từ các nền tảng bên ngoài.  
* Chính sách đăng ký và danh sách chờ: Cần thống nhất thời hạn đăng ký, điều kiện hủy đăng ký, thời điểm ngừng tiếp nhận hoặc tự động bổ sung người từ danh sách chờ, và việc người được chuyển từ danh sách chờ có cần xác nhận lại hay không.  
* Điều kiện tham gia và thông tin workshop: Cần xác định các điều kiện giới hạn đối tượng tham gia được hỗ trợ trong phiên bản đầu tiên, cũng như cách thể hiện thông tin về đơn vị tổ chức và điểm rèn luyện nếu nội dung này thuộc phạm vi dự án.  
* Xác thực và thông báo: Cần đánh giá khả năng tích hợp đăng nhập bằng tài khoản Microsoft của trường, xác định phương án thay thế khi chưa thể tích hợp và lựa chọn hình thức thông báo phù hợp với phạm vi đồ án.  
* Điểm danh và xử lý ngoại lệ: Cần xác định cách xử lý người đã đăng ký nhưng không đến, việc bổ sung người tham gia tại chỗ, và quy trình cập nhật danh sách khi workshop thay đổi lịch hoặc bị hủy.

<a id="catalogue-yêu-cầu"></a>
<a id="415-catalogue-yêu-cầu"></a>

#### 4.1.5. Catalogue yêu cầu

<a id="4151-yêu-cầu-chức-năng"></a>

##### 4.1.5.1. Yêu cầu chức năng

| Mã | Nguồn | Độ ưu tiên | Phiên bản | Mô tả yêu cầu | Lý do | Tiêu chuẩn kiểm chứng |
| :---: | :---: | :---: | :---: | ----- | ----- | ----- |
| FR-01 | N-01 | Must | 1.0 | Hệ thống phải cho phép người dùng xem danh sách các workshop đang được tổ chức, bao gồm các thông tin cơ bản như tên, thời gian, địa điểm và trạng thái đăng ký. | Tập trung thông tin workshop về một nền tảng duy nhất, giúp sinh viên dễ dàng tra cứu. | Khi có các workshop hợp lệ, hệ thống hiển thị danh sách tương ứng; thông tin hiển thị khớp với dữ liệu đã lưu. |
| FR-02 | N-01 | Must | 1.0 | Hệ thống phải cho phép sinh viên tìm kiếm và lọc workshop theo các tiêu chí phù hợp. | Giúp sinh viên nhanh chóng tìm được workshop quan tâm thay vì tìm kiếm trên nhiều kênh. | Với từ khóa hoặc tiêu chí lọc hợp lệ, hệ thống trả về các workshop phù hợp; khi không có kết quả phải thông báo rõ ràng. |
| FR-03 | N-01 | Must | 1.0 | Hệ thống phải cho phép người dùng xem thông tin chi tiết của workshop, bao gồm nội dung, thời gian, địa điểm, đối tượng tham gia, sức chứa và thời hạn đăng ký. | Cung cấp đầy đủ thông tin cần thiết trước khi sinh viên quyết định đăng ký. | Trang chi tiết hiển thị đầy đủ các trường thông tin đã được khai báo cho workshop. |
| FR-04 | N-01,N-02 | Must | 1.0 | Hệ thống phải cho phép sinh viên đăng ký workshop khi workshop đang mở đăng ký và còn khả năng tiếp nhận. | Thực hiện quy trình đăng ký tập trung thay cho việc đăng ký qua các biểu mẫu rời rạc. | Đăng ký hợp lệ được ghi nhận và sinh viên nhận trạng thái tham gia; đăng ký không hợp lệ bị từ chối với lý do phù hợp. |
| FR-05 | N-02 | Must | 1.0 | Khi workshop đã đủ sức chứa, hệ thống phải cho phép sinh viên tham gia danh sách chờ thay vì từ chối hoàn toàn việc đăng ký. | Tạo cơ hội cho sinh viên tham gia khi có vị trí phát sinh. | Khi số lượng người tham gia đạt sức chứa, đăng ký mới được ghi nhận ở trạng thái chờ và có thứ tự trong danh sách. |
| FR-06 | N-02 | Must | 1.0 | Hệ thống phải tự động xử lý danh sách chờ theo thứ tự đăng ký khi có vị trí phù hợp được giải phóng. | Giảm thao tác thủ công và tận dụng các vị trí trống phát sinh. | Khi một vị trí được giải phóng, người đứng đầu danh sách chờ được xử lý trước những người đăng ký sau; sức chứa không bị vượt quá. |
| FR-07 | N-02 | Must | 1.0 | Hệ thống cho phép sinh viên hủy đăng ký workshop hoặc rời khỏi danh sách chờ theo quy định. | Giúp sinh viên chủ động thay đổi đăng ký và giải phóng vị trí cho người khác. | Giúp sinh viên chủ động thay đổi đăng ký và giải phóng vị trí cho người khác. |
| FR-08 | N-01,N-02 | Must | 1.0 | Hệ thống cho phép sinh viên xem trạng thái đăng ký của mình, bao gồm đã đăng ký, danh sách chờ hoặc đã hủy. | Giúp sinh viên biết chính xác tình trạng tham gia workshop. | Trạng thái hiển thị đúng với dữ liệu đăng ký thực tế, cập nhật theo thời gian thực.. |
| FR-09 | N-03 | Must | 1.0 | Hệ thống phải cho phép người dùng đăng nhập và xác thực quyền truy cập theo vai trò. | Đảm bảo sinh viên và ban tổ chức chỉ sử dụng các chức năng phù hợp với quyền được cấp. | Người dùng đăng nhập hợp lệ được cấp quyền tương ứng; thao tác ngoài quyền bị từ chối. |
| FR-10 | N-03 | Must | 1.0 | Hệ thống phải cho phép ban tổ chức tạo, hủy, chỉnh sửa, mở/đóng đăng ký và quản lý workshop thuộc phạm vi phụ trách. | Giảm việc quản lý workshop bằng nhiều công cụ rời rạc. | Ban tổ chức có thể thực hiện các thao tác được cấp quyền; dữ liệu workshop được cập nhật chính xác. |
| FR-11 | N-03 | Must | 1.0 | Hệ thống phải cho phép ban tổ chức xem và quản lý danh sách người tham gia chính thức và danh sách chờ. | Giúp ban tổ chức theo dõi tập trung tình hình đăng ký thay cho việc tổng hợp thủ công. | Danh sách hiển thị đúng trạng thái và thứ tự; thay đổi hợp lệ được phản ánh nhất quán. |
| FR-12 | N-02, N-03 | Must | 1.0 | Hệ thống phải duy trì tính nhất quán giữa sức chứa, danh sách tham gia chính thức và danh sách chờ trong quá trình đăng ký, hủy và xử lý vị trí trống. | Đảm bảo cơ chế waiting list hoạt động chính xác và không phát sinh vượt số lượng cho phép. | Trong các trường hợp đăng ký, hủy và chuyển từ danh sách chờ, số người tham gia chính thức không vượt sức chứa và thứ tự danh sách chờ được bảo toàn. |

<a id="4152-yêu-cầu-phi-chức-năng"></a>

##### 4.1.5.2. Yêu cầu phi chức năng

| Mã | Nguồn | Độ ưu tiên | Phiên bản | Mô tả yêu cầu | Lý do | Tiêu chuẩn kiểm chứng |
| :---: | :---: | :---: | :---: | ----- | ----- | ----- |
| NFR-01 | N-01, N-03 | Should | 1.0 | Giao diện phải rõ ràng, dễ thao tác và phù hợp với các thao tác chính của sinh viên và ban tổ chức trên máy tính và thiết bị di động. | Hệ thống phục vụ nhiều nhóm người dùng và cần thay thế các quy trình hiện tại vốn đơn giản như biểu mẫu đăng ký. | Người dùng thử nghiệm có thể thực hiện các tác vụ chính như xem workshop, đăng ký và quản lý danh sách mà không gặp lỗi giao diện nghiêm trọng trên thiết bị được hỗ trợ. |
| NFR-02 | N-01 | Should | 1.0 | Website phải hoạt động ổn định trên các trình duyệt phổ biến và các kích thước màn hình được xác định trong phạm vi dự án. | Sinh viên có thể truy cập hệ thống từ nhiều thiết bị và trình duyệt khác nhau. | Kiểm thử các chức năng chính trên ma trận trình duyệt và thiết bị đã thống nhất; không xuất hiện lỗi chức năng nghiêm trọng. |
| NFR-03 | N-01, N-02 | Must | 1.0 | Các thao tác thông thường như xem danh sách, tìm kiếm, xem chi tiết và đăng ký phải có thời gian phản hồi phù hợp; mục tiêu phiên bản đồ án không quá 3 giây trong môi trường kiểm thử xác định. | Hệ thống cần phản hồi nhanh, đặc biệt trong thời điểm nhiều sinh viên cùng đăng ký workshop. | Đo thời gian phản hồi của các thao tác được chọn trong môi trường và tải kiểm thử đã xác định; kết quả đáp ứng ngưỡng đã thống nhất. |
| NFR-04 | N-02,N-03 | Must | 1.0 | Hệ thống phải xử lý nhất quán khi nhiều người cùng đăng ký hoặc cùng thao tác trên một workshop, bảo đảm không vượt sức chứa và không tạo đăng ký trùng còn hiệu lực. | Đây là yêu cầu quan trọng để cơ chế capacity và waiting list hoạt động chính xác. | Thực hiện kiểm thử đồng thời tại thời điểm chỉ còn một hoặc một số ít vị trí; số người được xác nhận không vượt sức chứa và dữ liệu không bị trùng hoặc mất nhất quán. |
| NFR-05 | N-03 | Must | 1.0 | Hệ thống phải xác thực người dùng và kiểm soát quyền truy cập theo vai trò; dữ liệu cá nhân và thông tin đăng ký chỉ được truy cập bởi người có quyền phù hợp. | Workshop có dữ liệu tài khoản, đăng ký và thông tin đăng ký của sinh viên. | Thử truy cập bằng các vai trò khác nhau; người dùng không có quyền không thể thực hiện hoặc xem dữ liệu ngoài phạm vi được cấp. |
| NFR-06 | N-02, N-03 | Must | 1.0 | Hệ thống phải đảm bảo dữ liệu workshop, danh sách đăng ký, danh sách chờ được lưu trữ nhất quán và không bị sai lệch khi thực hiện các thao tác hợp lệ. | Dữ liệu là cơ sở để ban tổ chức quản lý workshop và đối soát kết quả tham dự. | Sau các thao tác đăng ký, hủy đăng ký, chuyển danh sách chờ, dữ liệu trong hệ thống phải phản ánh đúng trạng thái nghiệp vụ và không phát sinh bản ghi mâu thuẫn. |


<a id="4153-quy-định-nghiệp-vụ"></a>

##### 4.1.5.3. Quy định nghiệp vụ

| Mã | Quy định nghiệp vụ | FR liên quan |
| :---: | ----- | :---: |
| BR-01 | Mỗi sinh viên chỉ được có một đăng ký hợp lệ cho mỗi workshop tại một thời điểm. | FR-04, FR-07 |
| BR-02 | Sinh viên chỉ được đăng ký tham gia workshop khi workshop đang mở đăng ký và sinh viên đáp ứng các điều kiện đăng ký. | FR-04 |
| BR-03 | Khi số lượng người tham gia chính thức đạt sức chứa tối đa, các sinh viên đăng ký tiếp theo được đưa vào danh sách chờ thay vì danh sách tham gia chính thức. | FR-05 |
| BR-04 | Danh sách chờ được sắp xếp theo thứ tự đăng ký; sinh viên đăng ký trước được ưu tiên xử lý trước. | FR-05, FR-06 |
| BR-05 | Khi có vị trí phù hợp được giải phóng, hệ thống tự động chuyển các lượt chờ đủ điều kiện theo FIFO lên chính thức đến hết suất hoặc hết người đủ điều kiện, không đợi sinh viên xác nhận lại. | FR-06 |
| BR-06 | Sinh viên chỉ được hủy đăng ký hoặc rời danh sách chờ khi đáp ứng các điều kiện hủy do hệ thống quy định. | FR-07 |
| BR-07 | Số lượng người tham gia chính thức không được vượt quá sức chứa của workshop; việc đăng ký, hủy đăng ký và chuyển từ danh sách chờ phải đảm bảo tính nhất quán dữ liệu. | FR-04, FR-06, FR-07, FR-12 |
| BR-08 | Chỉ người tổ chức có quyền quản lý workshop tương ứng mới được thực hiện các thao tác quản lý workshop và danh sách người tham gia của workshop đó. | FR-09, FR-10, FR-11 |


<a id="scenario-và-phương-pháp-kiểm-thử-dự-kiến"></a>
<a id="416-scenario-và-phương-pháp-kiểm-thử-dự-kiến"></a>

#### 4.1.6. Scenario và phương pháp kiểm thử dự kiến

<a id="4161-scenario-tiêu-biểu"></a>

##### 4.1.6.1. Scenario tiêu biểu

<a id="41611-scenario-1-sinh-viên-đăng-ký-workshop-vào-danh-sách-chờ"></a>

###### 4.1.6.1.1. Scenario 1: Sinh viên đăng ký workshop vào danh sách chờ

* **Tác nhân:** Sinh viên.  
* **Mục tiêu:** Cho phép sinh viên đăng ký chờ khi workshop đã đủ sức chứa.  
* **Luồng chính:**   
  * Sinh viên đăng nhập, xem chi tiết workshop đang mở đăng ký và chọn đăng ký.  
  * Hệ thống kiểm tra điều kiện đăng ký và xác định workshop đã đủ sức chứa.  
  * Sinh viên xác nhận đồng ý vào chờ; hệ thống ghi nhận đăng ký với trạng thái **Danh sách chờ** và xác định vị trí của sinh viên theo thứ tự đăng ký.
  * Hệ thống thông báo kết quả và vị trí trong danh sách chờ cho sinh viên.  
* **Kết quả:** Sinh viên được ghi nhận trong danh sách chờ; số người tham gia chính thức không vượt quá sức chứa.  
* **Quy tắc nghiệp vụ liên quan:** BR-02, BR-03, BR-04, BR-07.

<a id="41612-scenario-2-sinh-viên-hủy-đăng-ký-và-hệ-thống-tự-động-xử-lý-danh-sách-chờ"></a>

###### 4.1.6.1.2. Scenario 2: Sinh viên hủy đăng ký và hệ thống tự động xử lý danh sách chờ

* **Tác nhân:** Sinh viên và hệ thống.  
* **Mục tiêu:** Tận dụng suất tham dự được giải phóng và giảm thao tác xử lý thủ công.  
* **Luồng chính:**  
  * Sinh viên yêu cầu hủy đăng ký khi vẫn còn trong thời hạn cho phép.  
  * Hệ thống kiểm tra điều kiện hủy và chuyển đăng ký của sinh viên sang trạng thái **Đã hủy**.  
  * Nếu còn suất và người chờ đủ điều kiện, hệ thống lần lượt chuyển theo FIFO sang **Đã xác nhận**, không đợi xác nhận lại. Tăng capacity cũng gọi cùng routine trước start; withdrawal chỉ loại khỏi queue, không tạo suất mới.
  * Hệ thống cập nhật vị trí của các sinh viên còn lại trong danh sách chờ và thông báo kết quả.  
* **Kết quả:** Suất tham dự được phân bổ theo thứ tự ưu tiên; sức chứa và trạng thái đăng ký được duy trì nhất quán.  
* **Quy tắc nghiệp vụ liên quan:** BR-04, BR-05, BR-06, BR-07.

<a id="41613-scenario-3-người-tổ-chức-tạo-và-mở-đăng-ký-workshop"></a>

###### 4.1.6.1.3. Scenario 3: Người tổ chức tạo và mở đăng ký workshop

* **Tác nhân:** Người tổ chức.  
* **Mục tiêu:** Cho phép người tổ chức quản lý và công bố workshop trên một nền tảng tập trung.  
* **Luồng chính:**  
  * Người tổ chức đăng nhập và nhập thông tin workshop, bao gồm tên, mô tả, thời gian, địa điểm, sức chứa và thời hạn đăng ký.  
  * Hệ thống kiểm tra các thông tin bắt buộc và tính hợp lệ của dữ liệu.  
  * Khi thông tin hợp lệ, hệ thống lưu workshop và chuyển trạng thái sang **Đang mở đăng ký** theo thao tác của người tổ chức.  
  * Hệ thống công bố thông tin để sinh viên có thể tìm kiếm và đăng ký.  
* **Kết quả:** Workshop được tạo và công bố với thông tin hợp lệ, sẵn sàng tiếp nhận đăng ký.  
* **Quy tắc nghiệp vụ liên quan:** BR-08 

<a id="4162-phương-pháp-kiểm-thử-dự-kiến"></a>

##### 4.1.6.2. Phương pháp kiểm thử dự kiến

| Phương pháp | Nội dung kiểm thử dự kiến |
| :---- | :---- |
| Kiểm thử chức năng | Kiểm tra các chức năng xem, tìm kiếm workshop, đăng ký, hủy đăng ký và theo dõi trạng thái đăng ký. |
| Kiểm thử quy tắc nghiệp vụ | Kiểm tra việc đưa sinh viên vào danh sách chờ khi workshop đủ chỗ, xử lý danh sách chờ theo FIFO và bảo đảm số người tham gia chính thức không vượt sức chứa. |
| Kiểm thử phân quyền | Kiểm tra sinh viên và Ban tổ chức chỉ được thực hiện các thao tác phù hợp với vai trò và phạm vi được cấp quyền. |
| Kiểm thử dữ liệu và xử lý đồng thời | Kiểm tra các trường hợp nhiều sinh viên đăng ký gần như cùng lúc, đặc biệt khi workshop chỉ còn một suất; xác minh không vượt sức chứa hoặc phát sinh đăng ký trùng. |
| Kiểm thử khả năng sử dụng và tương thích | Thử nghiệm các luồng thao tác chính trên những trình duyệt, thiết bị và kích thước màn hình đã xác định trong phạm vi dự án. |
| Đánh giá yêu cầu với người dùng | Đối chiếu các luồng chức năng và bản chạy thử với nhu cầu đã xác định; ghi nhận phản hồi để phát hiện yêu cầu chưa rõ hoặc chưa đáp ứng đúng vấn đề. |


<a id="kế-hoạch-phát-triển-chi-tiết"></a>
<a id="42-kế-hoạch-phát-triển-chi-tiết"></a>

### 4.2. Kế hoạch phát triển chi tiết

Nhóm lựa chọn mô hình Scrum để tổ chức quá trình phát triển phần mềm theo các giai đoạn ngắn, có mục tiêu cụ thể và sản phẩm đầu ra có thể kiểm tra sau mỗi Sprint. Kế hoạch phát triển được chia thành các giai đoạn như sau:

| Giai đoạn | Thời lượng dự kiến  | Công việc chính | Sản phẩm đầu ra |
| ----- | :---: | ----- | ----- |
| Sprint 0 – Khởi tạo và phân tích | Tuần 1 | Xác nhận pain point, khảo sát người dùng, xác định phạm vi, thống nhất yêu cầu và quy tắc nghiệp vụ | Proposal hoàn chỉnh, danh sách yêu cầu, Product Backlog  |
| Sprint 1 – Thiết kế hệ thống và chuẩn bị môi trường | Tuần 2 | Thiết kế kiến trúc tổng thể, mô hình dữ liệu và API; phác thảo giao diện; lựa chọn công nghệ; thiết lập môi trường phát triển và kiểm thử; xác định phương án xác thực và phân quyền. | Sơ đồ kiến trúc; mô hình dữ liệu; đặc tả API cơ bản; prototype giao diện; môi trường phát triển có thể sử dụng. |
| Sprint 2 – Chức năng workshop và tài khoản | Tuần 3-4 | Xây dựng chức năng xác thực, phân quyền; tạo, chỉnh sửa, công bố và quản lý trạng thái workshop; triển khai xem chi tiết, tìm kiếm và lọc workshop; kiểm thử các chức năng sau khi hoàn thành. | Phiên bản có thể đăng nhập, kiểm soát quyền truy cập và thực hiện các chức năng quản lý, tra cứu workshop cơ bản. |
| Sprint 3 – Đăng ký và danh sách chờ | Tuần 5-6 | Triển khai đăng ký, hủy đăng ký, rời danh sách chờ; kiểm tra điều kiện và sức chứa; xử lý danh sách chờ theo FIFO; xem thứ tự trong danh sách, tự động chuyển người phù hợp từ danh sách chờ khi có suất trống; kiểm thử các trường hợp ngoại lệ và đăng ký đồng thời. | Phiên bản hoàn chỉnh các luồng nghiệp vụ cốt lõi; dữ liệu đăng ký và danh sách chờ được cập nhật nhất quán. |
| Sprint 4 – Hoàn thiện và kiểm thử | Tuần 7 | Kiểm thử tích hợp, chức năng, phân quyền và xử lý đồng thời; kiểm tra các trường hợp biên; kiểm thử giao diện trên các thiết bị và trình duyệt thuộc phạm vi hỗ trợ; sửa lỗi và kiểm tra hồi quy. | Phiên bản đã được kiểm thử; danh sách lỗi và kết quả xử lý; kết quả kiểm thử các yêu cầu quan trọng. |
| Sprint 5 – Triển khai và nghiệm thu | Tuần 8 | Triển khai website lên môi trường demo; kiểm tra cấu hình và dữ liệu; chạy thử các kịch bản chính; hoàn thiện tài liệu hướng dẫn, báo cáo và kịch bản demo. | Triển khai website lên môi trường demo; kiểm tra cấu hình và dữ liệu; chạy thử các kịch bản chính; hoàn thiện tài liệu hướng dẫn, báo cáo và kịch bản demo. |


<a id="cách-thức-quản-lý-tiến-độ"></a>
<a id="421-cách-thức-quản-lý-tiến-độ"></a>

#### 4.2.1. Cách thức quản lý tiến độ

* Đầu mỗi Sprint: Nhóm thống nhất mục tiêu, lựa chọn công việc từ Product Backlog và phân chia nhiệm vụ thành các đầu việc cụ thể trong Sprint Backlog.  
* Trong mỗi Sprint: Các thành viên cập nhật tiến độ, trao đổi khó khăn và phối hợp xử lý các phần việc có liên quan. Những vấn đề ảnh hưởng đến tiến độ hoặc tính đúng đắn của hệ thống cần được ghi nhận và giải quyết sớm.  
* Cuối mỗi Sprint: Nhóm kiểm tra sản phẩm đầu ra, đối chiếu với mục tiêu đã đặt ra và thực hiện kiểm thử phù hợp. Các lỗi được ghi nhận để sửa chữa hoặc đưa vào kế hoạch Sprint tiếp theo.  
* Kiểm thử xuyên suốt: Các chức năng được kiểm thử ngay sau khi triển khai và tiếp tục được kiểm tra khi tích hợp với những chức năng khác. Đặc biệt, các quy tắc về sức chứa, đăng ký trùng, thứ tự FIFO và phân quyền cần được kiểm tra trước khi hoàn thiện toàn bộ hệ thống.  
* Quản lý thay đổi: Các yêu cầu phát sinh được ghi nhận trong Product Backlog và xem xét dựa trên mức độ ưu tiên, nguồn lực và thời gian còn lại. Những thay đổi không thuộc phạm vi cốt lõi chỉ được thực hiện khi không ảnh hưởng đến các chức năng bắt buộc.

<a id="tiêu-chí-hoàn-thành"></a>
<a id="422-tiêu-chí-hoàn-thành"></a>

#### 4.2.2. Tiêu chí hoàn thành

* Một chức năng được xem là hoàn thành khi đáp ứng các điều kiện sau:  
* Đáp ứng yêu cầu và quy tắc nghiệp vụ đã thống nhất.  
* Được kiểm thử với các trường hợp chính và những trường hợp ngoại lệ phù hợp.  
* Không còn lỗi nghiêm trọng ảnh hưởng đến chức năng hoặc tính nhất quán dữ liệu.  
* Được tích hợp và kiểm tra trong môi trường phát triển chung của nhóm.  
* Có hướng dẫn hoặc ghi chú cần thiết để các thành viên khác có thể sử dụng và tiếp tục phát triển.

<a id="quản-lý-rủi-ro-và-ưu-tiên"></a>
<a id="423-quản-lý-rủi-ro-và-ưu-tiên"></a>

#### 4.2.3. Quản lý rủi ro và ưu tiên

* Trong trường hợp tiến độ bị chậm hoặc phát sinh khó khăn kỹ thuật, nhóm ưu tiên hoàn thành các chức năng bắt buộc theo thứ tự: xác thực và phân quyền cơ bản, quản lý workshop, đăng ký và hủy đăng ký, quản lý sức chứa, xử lý danh sách chờ FIFO. Các chức năng mở rộng sẽ được xem xét sau khi những luồng nghiệp vụ cốt lõi hoạt động ổn định.  
* Nhóm dành thời gian ở Sprint 4 và Sprint 5 để sửa lỗi, kiểm tra tích hợp và hoàn thiện bản demo. Nếu có hạng mục không thể hoàn thành đúng kế hoạch, nhóm sẽ đánh giá lại phạm vi và điều chỉnh mức độ ưu tiên thay vì cắt giảm việc kiểm thử các chức năng cốt lõi.  
* Kế hoạch trên là dự kiến và có thể được điều chỉnh theo tiến độ thực tế. Tuy nhiên, nhóm cần bảo đảm mỗi Sprint tạo ra kết quả có thể kiểm tra, đồng thời dành đủ thời gian để xác minh tính đúng đắn của các luồng đăng ký, sức chứa và danh sách chờ trước khi nghiệm thu.

<a id="kế-hoạch-nhân-sự-&-chi-phí"></a>
<a id="5-kế-hoạch-nhân-sự--chi-phí"></a>

## 5. Kế hoạch nhân sự & chi phí

<a id="kế-hoạch-nhân-sự"></a>
<a id="51-kế-hoạch-nhân-sự"></a>

### 5.1. Kế hoạch nhân sự

Dự án được thực hiện bởi nhóm 4 sinh viên trong thời gian dự kiến 8 tuần. Các thành viên phối hợp theo mô hình Scrum, phân chia công việc theo từng giai đoạn phát triển và hỗ trợ lẫn nhau khi cần thiết. Mỗi thành viên chịu trách nhiệm chính đối với các nhiệm vụ được phân công, đồng thời tham gia kiểm thử và đánh giá sản phẩm chung.

| Nhân sự | Vai trò chính | Công việc | Sản phẩm đầu ra |
| :---- | :---- | :---- | :---- |
| Anh, Đạt | Quản lý workshop và tìm kiếm  | Frontend: giao diện danh sách, tìm kiếm, lọc và xem chi tiết workshop. Backend: API tạo, chỉnh sửa, công bố và cập nhật trạng thái workshop. | Module quản lý và tra cứu workshop hoạt động đầy đủ. |
| Lợi, Trang | Đăng ký workshop và danh sách chờ | Frontend: giao diện đăng ký, hủy đăng ký, xem trạng thái và thứ tự trong danh sách chờ. Backend: xử lý đăng ký, hủy đăng ký, sức chứa, đăng ký trùng và quy tắc FIFO. | Module đăng ký và danh sách chờ đáp ứng các quy tắc nghiệp vụ. |
| Anh, Đạt  | Tài khoản, phân quyền và điểm danh | Backend: xác thực, phân quyền sinh viên/người tổ chức, kiểm tra quyền truy cập. Frontend: giao diện đăng nhập, quản lý người tham gia và điểm danh. Kiểm thử: kiểm tra quyền và dữ liệu người dùng. | Module tài khoản, phân quyền và điểm danh hoạt động đúng. |
| Lợi, Trang | Cơ sở dữ liệu, tích hợp và kiểm thử | Thiết kế và quản lý cơ sở dữ liệu; thống nhất cấu trúc dữ liệu/API với các thành viên; thiết lập môi trường chung; tích hợp Frontend–Backend; viết và thực hiện kiểm thử tích hợp, kiểm thử dữ liệu và các tình huống đồng thời; hỗ trợ triển khai demo. | Cơ sở dữ liệu dùng chung, các module được tích hợp, kết quả kiểm thử và bản demo. |

Các thành viên vẫn phối hợp kiểm thử, sửa lỗi và hoàn thiện tài liệu cho module của mình. Việc phân công chi tiết sẽ được thống nhất khi lập Sprint Backlog ở đầu mỗi Sprint và có thể điều chỉnh tùy theo tiến độ thực tế.

<a id="dự-toán-chi-phí"></a>
<a id="52-dự-toán-chi-phí"></a>

### 5.2. Dự toán chi phí

Nhóm dự kiến tận dụng các thiết bị cá nhân và các công cụ phát triển phần mềm miễn phí để tiết kiệm chi phí trong quá trình thực hiện đồ án. Chi phí chủ yếu có thể phát sinh từ việc triển khai website, sử dụng dịch vụ lưu trữ và các chi phí vận hành liên quan.

Bảng dự toán chi phí được xây dựng cho toàn bộ thời gian thực hiện đồ án trong 8 tuần như sau:

| Hạng mục | Cơ sở dự toán | Chi phí dự kiến |
| ----- | :---- | ----- |
| Thiết bị phát triển và kiểm thử | Sử dụng máy tính và điện thoại hiện có của các thành viên, không mua thêm thiết bị. | 0 đồng. |
| Công cụ lập trình | Sử dụng Visual Studio Code. Microsoft xác nhận công cụ này miễn phí cho mục đích cá nhân và thương mại. | 0 đồng. |
| Quản lý mã nguồn | Sử dụng GitHub Free, có giá 0 USD/tháng và hỗ trợ repository công khai, riêng tư. | 0 đồng. |
| Triển khai giao diện website | Sử dụng Render Static Site miễn phí trong hạn mức của nhà cung cấp. Website sử dụng địa chỉ onrender.com được cấp sẵn và chứng chỉ HTTPS miễn phí, không mua tên miền riêng | 0 đồng. |
| Triển khai Backend | Sử dụng Render Free Web Service trong quá trình phát triển và thử nghiệm. | 0 đồng. |
| Cơ sở dữ liệu | Sử dụng Supabase Free với giá 0 USD/tháng, bao gồm dung lượng database 500 MB. | 0 đồng. |
| Nhân công | Bốn thành viên tự thực hiện đồ án trong phạm vi môn học, không thuê nhân sự bên ngoài. | 0 đồng. |

Các khoản chi phí trên là ước tính phục vụ lập kế hoạch, không phải báo giá chính thức. Chi phí thực tế phụ thuộc vào nền tảng triển khai, thời gian sử dụng và nhu cầu của nhóm. 

Nhóm sẽ ưu tiên các giải pháp miễn phí trong suốt quá trình phát triển. Việc mua tên miền hoặc nâng cấp dịch vụ lưu trữ chỉ được thực hiện khi thật sự cần thiết và được các thành viên thống nhất. Nếu không phát sinh nhu cầu sử dụng dịch vụ trả phí, tổng chi phí thực tế có thể thấp hơn mức dự toán.


<a id="đồng-bộ-baseline-v1-ngày-14122026"></a>
<a id="6-đồng-bộ-baseline-v1-ngày-14122026"></a>

## 6. Đồng bộ baseline v1 ngày 14/12/2026

Các quyết định đã được người dùng xác nhận thông qua; chưa có bằng chứng runtime ứng dụng. Demo sử dụng Supabase Auth Email/Password, public signup chỉ tạo student; Microsoft OAuth giai đoạn sau. V1 roster/CSV, không có API check-in. Việc điểm danh tại sự kiện có thể dùng CSV ngoài hệ thống; cột checked_in_* dự phòng không mở rộng scope v1.

Workshop API tạo published/open (mốc mở do DB cấp), category bắt buộc, speaker nullable; điều kiện tham gia được Backend/RPC kiểm tra trên fixture khoa/MSSV do quản trị cấp, student không tự sửa. Đăng ký full chỉ ghi chờ sau consent; đã chờ thì tự đôn khi cancel confirmed/tăng capacity hợp lệ. Giữ FIFO `(joined_at,id)`, unique active và rollback cả tentative promotion khi admission thất bại. Backend dùng RPC-only kể cả create workshop, không đổi grants trước khi routine đã test. Auth/FIFO runtime và nguồn hồ sơ production không được coi đã nghiệm thu.

Các câu hỏi khảo sát ở trên là lịch sử thu thập yêu cầu; các lựa chọn đã được người dùng chốt không phải câu hỏi mở lại. [Contract](API_CONTRACT.md) ghi quy tắc triển khai/bằng chứng, team review còn cần theo phân công.

<a id="wms-delivery"></a>
<a id="wms-delivery-coordination-và-interface-freeze"></a>
<a id="7-wms-delivery-coordination-và-interface-freeze"></a>

## 7. WMS delivery coordination và interface freeze

Phần này sở hữu dependency DAG, đề xuất phân công và IC-01–IC-11; không thay đổi assignees/Issues. Kiến trúc ở [thiết kế](TAI_LIEU_THIET_KE.md#architecture-decisions), chữ ký ở [backend README](../backend/README.md#wms-interfaces), PoC/gates ở [kiểm thử](TAI_LIEU_KIEM_THU.md#wms-verification). Các phân công mới và signature vẫn Proposed; POC chưa chạy. Snapshot 17/12/2026: main `4c5c4e6`, #1/#2/#4/#6 closed; #3/#5/#7–#15 open, PR #21 open. Không coi UI/mock là backend runtime completion.

<a id="81-dependency-gates-proposed-parallel-development-approved"></a>
<a id="71-dependency-gates-proposed-parallel-development-approved"></a>

### 7.1. Dependency gates (Proposed; parallel development approved)

```mermaid
flowchart TD
  A[Docs alignment and freeze required interfaces] --> D[Shared backend contracts / composition]
  B[PR 20 merged / Issue 6 closed]
  C[Early DB Foundation migration / PoC 01-03]
  B --> D[Shared backend contracts / composition]
  C --> D
  D --> E[#3 auth/create + #5 detail + list runtime #4 follow-up]
  C --> E
  E --> G[#7 Sprint 1 integration]
  A --> F[Freeze FIFO / eligibility helper signatures]
  C --> F
  F --> H[#11 shared FIFO helper implementation]
  G --> H
  G --> I[#8 management]
  G --> J[#9 search/roster]
  G --> K[#10 registration]
  H -->|helper implementation for final integration| I
  H -->|helper implementation for final integration| K
  I --> L[#12 E2E]
  J --> L
  K --> L
  H --> L
  L --> M[#13 concurrency / #14 cross-testing]
  M --> N[#15 production readiness G8]
```

**Parallel development:** docs alignment, early PoC and independent FE/UI review proceed concurrently; do not wait for all comments/docs merges. DAG depicts integration/verification gates, not a prohibition on feature development before gates. #3/#5 may develop/review UI and typed wrappers against reviewed contracts; do not claim real runtime readiness until dependencies pass. POC-04 gates Auth; POC-05 gates #9 only; POC-06 gates affected subfeatures.

**Important:** #11 full implementation currently blocked by #7. Do not make #7 wait for #11 full completion (cycle). Shared interface freeze / foundation can occur before #7. If #3 create needs eligibility parser from shared package, deliver parser in foundation or a small early subtask, not in post-#7 full FIFO issue. #8/#10 can develop HTTP, UI, typed wrappers and own SQL against frozen contracts before #11 helper implementation is ready, but final DB integration cannot pass until helper is merged. #7 owns validation/integration of list from closed #4; assign runtime list implementation owner explicitly, not assume completed mock/UI means backend delivered. No duplicate GET /workshops implementation in #9.

<a id="82-work-ownership-and-update-plan"></a>
<a id="72-work-ownership-and-update-plan"></a>

### 7.2. Work ownership and update plan

| Issue / PR | Current responsibility / proposed additions | Depends on / deliverable |
|---|---|---|
| #1 (schema) | Preserve schema baseline; reference future foundation migration and verify migration/schema drift; do not reopen automatically | DB inventory, no edits to applied migrations |
| #2 (API contract) | Preserve HTTP/business semantics; docs-only alignment PR links canonical design and implementation interfaces; 413 PAYLOAD_TOO_LARGE / JSON 256 KiB already merged via #20; align FE error types | Team review, reconcile precedence/status/fields |
| #6 / PR #20 (@chaengnchang) | Merged/closed; no reopen or full RPC expansion. Author reports 17 HTTP tests pass and build success; prior smoke evidence; shared follow-up in Foundation/#9 | G1 merged, independent runtime evidence limited; base for dependent branches |
| Proposed Foundation Issue / PR | Single owner suggested @chaengnchang, reviewer suggested @NewB-S2deeC0de; schema wms, role/RLS/grants, POC-01–03, profile provisioning migration/POC-04, column grants, common parser/projection interfaces, migration order; coordinate other PoCs. Shared TS/error registry owner designated in team review | Early independent work package; assign actual issue number after approval |
| #3 (@NewB-S2deeC0de) | Auth/profile lookup, role/actor middleware, create + initial banner integration; AS-33/backfill, logout/account state reset, shared types and route guard contract | Foundation, POC-04 and storage subcheck POC-06 for banner; runtime RPC + Auth verification |
| #4 (closed, @DatBui1826) | No reopen by default; transfer real list backend follow-up to #7; reuse existing UI | #7 assign list RPC/repository, test FE–BE–DB |
| #5 (@Lowen-here) | PR #21 open at review snapshot; detail public RPC/repository/UI, availability projection | Foundation; shared Workshop model; no dependency on full #11 |
| #7 (whole team) | Integrate #3/#4/#5/#6 plus list runtime; compose router and shared dependencies; assign @DatBui1826 list baseline as proposed; verify Auth/permissions/public read | Sprint 1 integration gate, not full #11 |
| #8 (@NewB-S2deeC0de) | Management RPC/HTTP, organizer list, reuse banner implementation, capacity-change promotion caller | #7, shared FIFO helper before final DB integration |
| #9 (@DatBui1826) | Extend catalog filter signature, roster, CSV typed rows, queue rank and Auth email projection; CORS exposed Content-Disposition (or shared foundation), regression test | #7, POC-05; no duplicate list route |
| #10 (@Lowen-here) | Registration intent/idempotency, My Workshops, cancellation HTTP wrapper and FE | #7, shared FIFO helper + #11 cancel routine before integration |
| #11 (@chaengnchang) | SQL cancellation + promotion engine, eligibility reuse, lock protocol FOR NO KEY UPDATE candidate, column ACL/trigger tests, grants/negative tests/AS-26 | #7; early helper contract freeze to unblock #8/#10; helper implementation tested |
| #12 (whole team) | E2E full admission/waitlist/cancel/promote; two sessions, counts/ranks, polling deadline and rollback | #8–#11 |
| #13 (@chaengnchang) | 20–50 user concurrency, duplicate active/key conflict, deadline lock, no overbooking; report real results | #12 |
| #14 (cross-testing team) | Edge cases, authorization/privacy regressions, responsive, stale response/logout, CSV/banner tests | #12; #13 findings coordinated |
| #15 (whole team) | `release/v1.0-production-deployment`: Render Static Site/Web Service + Supabase Production, migrations/roles/secrets/TLS/CORS/bucket, safe smoke/permission inventory, sanitized demo seed | #13 and #14; G8 production readiness; no destructive probes |

Assignees shown for existing issues follow prior repo inspection; suggested extra responsibilities and foundation assignment are not changes on GitHub. Keep original descriptions, feature branches and review ownership unless team approves a change. Comments previously posted on seven issues remain relevant; future authorized coordination may add a concise follow-up referencing canonical documents and exact new dependencies, rather than reposting entire architecture specification. If changes to AC conflict with old comments, explicitly supersede relevant text, retain history. For #1/#2/#4 closed issues, prefer cross-reference rather than reopening by default. Confirm statuses before acting.

<a id="83-interface-freeze-checklist-before-dependent-implementationintegration"></a>
<a id="73-interface-freeze-checklist-before-dependent-implementationintegration"></a>

### 7.3. Interface freeze checklist (before dependent implementation/integration)

| ID | Freeze item | Producer / consumers | Acceptance gate |
|---|---|---|---|
| IC-01 | ActorContext/VerifiedIdentity, optional auth, guard errors | #3 → all modules | shared type import, 401/403/404 tests, AS-33 and logout reset |
| IC-02 | ApiResponse, pagination, ID/UTC validators, schema mapping | foundation/shared → FE/BE | bigint > 2^53, strict fields, empty page total |
| IC-03 | RouteSpec/prepare+handler manifest and DI | #6/#3/#7 → all modules | no uncovered protected route; CORS and precedence tests |
| IC-04 | SQL RPC signatures, output shapes, nullable args, outcome 200/201 | each owning issue + foundation → repositories | reviewed catalog, JSONB/typed CSV, nested bigint text, signature smoke tests |
| IC-05 | SQLSTATE registry and exception semantics | foundation + #11 → all modules | all expected errors mapped, unknown generic, rollback proof |
| IC-06 | Owner grants/RLS and runtime transport | foundation → DB modules | actual runtime role positive/negative tests POC-01–03, column ACL |
| IC-07 | Projection/availability/rank and eligibility parser | foundation + #5/#7/#11 → #8/#9/#10 | same snapshot/time, rank before filter, eligibility equivalence |
| IC-08 | promote_waitlist signature, pre/postconditions, lock mode/order, profile concurrency | #11 with #8/#10 | helper not executable by runtime, caller lock + AS-26 |
| IC-09 | Trusted email projection | foundation/#9 | minimal exposure, exact q filtering and snapshot |
| IC-10 | Storage ref/URL/compensation and frontend server-state adapter | #3/#8 and FE owners | getPublicUrl/public bucket PoC; unknown commit safe cleanup; stale-response, polling and logout tests |
| IC-11 | Migration ownership/order and test fixtures | foundation + all DB owners | clean install + upgrade, no secret/drift |

### 7.4. Issue #3 implementation freeze and dependencies

On 17/12/2026 the project user approved the Issue #3 subset of IC-01/02/03/04/05/10: shared actor types and paired manifest; profile/create/banner RPC signatures; JSONB/text IDs; W1001–W1015; minimal ownership guard and internal banner-path projection. Exact adapter contracts and implementation handoff are maintained in [backend README §6](../backend/README.md#6-issue-3-integration-status). This approval does not freeze every consumer interface or mark G0 complete for the whole system.

Historical17/12 status (superseded by DEC-01–06 below): Foundation ownership, provisioning/backfill, shared eligibility/projection/locking implementation, IC-06/07/08/11 and runtime evidence were open. No Foundation migration is added by the independent #3 implementation. Continue POC-01–03 and independent UI/adapters in parallel; runtime integration remains BLOCKED on the relevant Foundation/POC dependencies. The #3 track does not take over #5/#7 catalog or #11 FIFO, and POC-05 remains owned by #9.

### 7.5. Unified cross-review register (18/12 snapshot; current DEC-01–06 on20/12)

Snapshot: main57b3591, PR#25 application track; #3/#7–15 open, #5/#6 closed. Foundation owner is **not confirmed**: chaengnchang proposed owner/NewB-S2deeC0de proposed reviewer; user authorizes drafts/disposable local tests only. #7 team must name actual list runtime integrator; #5 owns detail consumer, #8 NewB-S2deeC0de, #9 DatBui1826, #10 Lowen-here, #11/#13 chaengnchang. No assignee changed. User-approved DEV preview is isolated scaffold; consumer feature/adapters remain their owners’ work.

| IC | Current agreement | Owner / consumers / next evidence |
|---|---|---|
| IC-01 | #3 scoped VerifiedIdentity/ActorContext approved; global review pending | #3/shared →all; verify imports/optional-token/profile/null cases |
| IC-02 | #3 JSONB/text bigint/error envelope approved; DEC-04 UTC Z+seconds+0–6 fraction, Gregorian0001–9999; #28 owns parity implementation | shared/#7 →FE/BE; nested ID and pagination snapshot parity |
| IC-03 | Paired manifest scoped approved; preview separate from auth | #6/#3/#7 →all; route coverage/precedence and zero-network preview |
| IC-04 | Four #3 entry signatures approved; other issue RPCs proposed | each owner+Foundation; freeze arguments/projections before consumer integration |
| IC-05 | W1001–W1015 scoped approved, rollback allowlist unchanged | shared/#11 →all; connection reuse is not rollback proof |
| IC-06 | DEC-02/03 Exact-deny; TEST target pinned, E1.7.4/E2 and actual authority/recovery pending; H04-B local candidate only | Trang Foundation owner; owner roles/ACL/RLS transfer and actual POC-01–03 |
| IC-07 | DEC-01/05 confirm Trang Foundation owner, projection NULL draft/absent and profile FOR SHARE/UPDATE(full_name) on public.users; Trang scoped T26-01/04 agreement at91772f9 ([review](https://github.com/NewB-S2deeC0de/se-event-management/pull/26#issuecomment-7867295931)); other parser/projection/lock consumers remain pending | Foundation+#5/#7/#11 →#8/#9/#10; review `database/drafts/foundation`, grammar/snapshot/counter ACL and UPDATE(full_name) lock privilege |
| IC-08 | DEC-05 conservative FOR UPDATE draft; promote_waitlist/shared full lock order remain proposed; no engine | #11 with#8/#10; profile lock order, caller lock and AS-26; no dependency cycle with#7 |
| IC-09 | Minimal email projection remains#9 gate | Foundation/#9; POC-05 not#3 prerequisite |
| IC-10 | #3 banner_path/URL/compensation scoped approved; consumer preview pending review | #3/#8+FE; separate POC-06 Storage vs DB, stale-state/manual reconciliation limits |
| IC-11 | DEC-01 Trang Foundation owner, Thế Anh reviewer/#3 SQL owner; draft010→020→030→040, no official migration IDs | Foundation+DB owners; clean/upgrade/drift and exact TEST evidence before apply |

All helper/grant/lock proposals in drafts require owner review. Local disposable tests do not freeze global G0 or certify G2/G3. PR boundaries: #25 WP0 only; separate Foundation drafts(WP1/2/4), #3 SQL draft(WP3/6 runbook) stacked on Foundation, verification tooling(WP5) stacked on #25. Do not apply draft SQL to shared projects or retire transitional grants until reviewed replacement is verified.

Foundation draft review update U26-01/02/U28-01: initial role inventory now fails closed on incoming/outgoing/transitive memberships, attributes/settings, ownership and effective ACL drift; routine creation requires atomic explicit REVOKE/exact GRANT/effective checks rather than schema-local default REVOKE. No shared Supabase global defaults change. Proposed ECMAScript trim helper and locale/submicrosecond boundaries require Foundation/consumer review; see `database/drafts/foundation/README.md`. Proposed ownership and global G0 remain unresolved.


Current approved DEC-01–06 (user/team20/12/2026) supersede earlier Proposed ownership/timestamp decisions, not historical evidence: Trang/chaengnchang is technical Foundation owner; Thế Anh/NewB-S2deeC0de reviewer and Issue3 SQL owner. No assignee/permission changes. Exact-deny is preferred only after actual isolated-TEST ACL inventory and concrete operator/maintenance authority; no silent drift repair or Owner-ACL fallback. Runtime/deployment principals stay separate; temporary SET/INHERIT/CREATE and residual CREATEROLE/maintenance ownership require explicit lifecycle verification. UTC input is uppercaseZ+explicit seconds+optional1–6 fraction (none means no decimal point), valid Gregorian0001–9999; #28 implements atomic API/TS/SQL parity and hands off reuse to other consumers. Conservative FOR UPDATE remains draft; profile FOR SHARE requires real exact UPDATE(full_name) on public.users, no broader role/counter mutation or runtime/browser memberships. DEC-06 allows read-only isolatedTEST inventory only after exact target/principal/operator inputs; currently BLOCKED_TARGET. No selected-policy promotion, globalG0 freeze, official migration/apply, remote mutation/activation or G2/G3 claim follows.


### 7.6. Issue #3 local completion candidate (21/12/2026)

User-reported joint agreement from Thế Anh/Trang authorizes local implementation, including H04-B for final review. It is not an exact-manifest owner approval. IC-01 retains the accepted verified actor and four RPC interfaces. IC-06 keeps deployed H04-A binding; the local B candidate retains only four `supabase_admin` grantor → `postgres` ADMIN edges, with SET/INHERIT false. This administrator can subsequently delegate privileges or rotate secrets; it is a deliberate policy change, not equivalent to A. IC-11 remains draft010→020→030→040; no official migration or schema snapshot is promoted.

The accepted #25/#27/#29 application work is reused. NEW-only provisioning, trusted operator backfill, strict v2 manifest, bounded Realtime collector and rollback-only H02 rehearsal are review candidates. Local/fixture tests cannot satisfy actual G2 or #3 G3. The known TEST target does not prove bootstrap, Auth trigger compensation, or surviving credential authority. Actual E2–E7 remain separately gated; default feature flags remain false. See [current operator handoff](../database/drafts/issue3/OPERATOR_HANDOFF.md#issue3-completion-candidate).
