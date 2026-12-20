import { expect, it, vi } from "vitest";
import { ApiError } from "./api";
import {
  createSubmission,
  validateCreate,
  localToUtc,
  type CreateWorkshopInput,
} from "./createWorkshop";
const input: CreateWorkshopInput = {
  title: "Workshop",
  description: "Plain text",
  category: "Free text",
  location: "Room",
  capacity: 1,
  start_at: "2099-01-02T00:00:00Z",
  end_at: "2099-01-02T01:00:00Z",
  registration_deadline: "2099-01-01T00:00:00Z",
};
const file = {} as File;
it("validates Unicode, capacity, eligibility and times; local time is explicitly converted", () => {
  expect(validateCreate(input)).toEqual({});
  expect(validateCreate({ ...input, title: "😀".repeat(200) })).toEqual({});
  expect(
    validateCreate({
      ...input,
      title: "😀".repeat(201),
      speaker: " ",
      capacity: 2147483648,
      eligibility_notes: "FACULTY=A;FACULTY=B",
    }),
  ).toHaveProperty("title");
  expect(validateCreate({ ...input, start_at: "bad" })).toHaveProperty(
    "start_at",
  );
  expect(localToUtc("invalid")).toBe("");
  expect(localToUtc("2099-01-01T12:30")).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/);
});
it("keeps created bigint ID and retries only banner after definite failure", async () => {
  const port = {
    create: vi.fn().mockResolvedValue("9007199254740993"),
    banner: vi
      .fn()
      .mockRejectedValueOnce(
        new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Bad image"),
      )
      .mockResolvedValue(undefined),
  };
  const flow = createSubmission(port);
  await flow.submit(input, file, () => {});
  expect(flow.snapshot()).toMatchObject({
    phase: "banner-retry",
    workshopId: "9007199254740993",
  });
  await flow.submit(input, file, () => {});
  expect(flow.snapshot().phase).toBe("created");
  expect(port.create).toHaveBeenCalledTimes(1);
  expect(port.banner).toHaveBeenCalledTimes(2);
});
it.each([
  new TypeError("Network timeout"),
  new ApiError(500, "INTERNAL_ERROR", "Server failure"),
])("blocks blind retry after uncertain create outcome", async (failure) => {
  const port = { create: vi.fn().mockRejectedValue(failure), banner: vi.fn() };
  const flow = createSubmission(port);
  await flow.submit(input, null, () => {});
  await flow.submit(input, null, () => {});
  expect(flow.snapshot().phase).toBe("uncertain");
  expect(port.create).toHaveBeenCalledTimes(1);
});
it("retains known ID when banner commit is uncertain and never uploads twice", async () => {
  const port = {
    create: vi.fn().mockResolvedValue("1"),
    banner: vi.fn().mockRejectedValue(new TypeError("lost response")),
  };
  const flow = createSubmission(port);
  await flow.submit(input, file, () => {});
  await flow.submit(input, file, () => {});
  expect(flow.snapshot()).toMatchObject({
    phase: "uncertain",
    workshopId: "1",
  });
  expect(port.banner).toHaveBeenCalledTimes(1);
});
it("prevents duplicate in-flight submits and successful create repeats", async () => {
  let resolve!: (id: string) => void;
  const create = vi.fn(
    () =>
      new Promise<string>((r) => {
        resolve = r;
      }),
  );
  const flow = createSubmission({ create, banner: vi.fn() });
  const first = flow.submit(input, null, () => {});
  await flow.submit(input, null, () => {});
  resolve("1");
  await first;
  await flow.submit(input, null, () => {});
  expect(create).toHaveBeenCalledTimes(1);
});
it("allows correction and retry only after definite create rejection", async () => {
  const port = {
    create: vi
      .fn()
      .mockRejectedValueOnce(new ApiError(400, "VALIDATION_ERROR", "Invalid"))
      .mockResolvedValue("1"),
    banner: vi.fn(),
  };
  const flow = createSubmission(port);
  await flow.submit(input, null, () => {});
  expect(flow.snapshot().phase).toBe("idle");
  await flow.submit(input, null, () => {});
  expect(flow.snapshot().phase).toBe("created");
  expect(port.create).toHaveBeenCalledTimes(2);
});
