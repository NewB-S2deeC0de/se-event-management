import { expect, it, vi } from "vitest";
import { createSubmission, type CreateWorkshopInput } from "./createWorkshop";
import {
  browserMutationJournal,
  memoryMutationJournal,
  parseMarker,
} from "./mutationJournal";
import { ApiError } from "./api";
const input: CreateWorkshopInput = {
  title: "Private title must not persist",
  description: "Private description",
  location: "Room",
  category: "General",
  capacity: 1,
  start_at: "2099-01-02T00:00:00Z",
  end_at: "2099-01-02T01:00:00Z",
  registration_deadline: "2099-01-01T00:00:00Z",
};
const file = {} as File;
it("F02 lost create response survives remount and never repeats POST", async () => {
  const journal = memoryMutationJournal();
  const port = {
    create: vi.fn().mockRejectedValue(new TypeError("lost response")),
    banner: vi.fn(),
  };
  await createSubmission(port, journal).submit(input, null, () => {});
  const restored = createSubmission(port, journal);
  expect(restored.snapshot().phase).toBe("uncertain");
  await restored.submit(input, null, () => {});
  expect(port.create).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(journal.read())).not.toContain(input.title);
  expect(Object.keys(journal.read()!)).toEqual(
    expect.arrayContaining(["version", "intent", "phase", "startedAt"]),
  );
});
it.each([
  new TypeError("lost banner response"),
  new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Rejected"),
])(
  "F02 known create ID is durable across banner failure/remount",
  async (failure) => {
    const journal = memoryMutationJournal();
    const port = {
      create: vi.fn().mockResolvedValue("9007199254740993"),
      banner: vi.fn().mockRejectedValue(failure),
    };
    await createSubmission(port, journal).submit(input, file, () => {});
    const next = createSubmission(port, journal);
    expect(next.snapshot().workshopId).toBe("9007199254740993");
    await next.submit(input, file, () => {});
    expect(port.create).toHaveBeenCalledTimes(1);
    if (failure instanceof TypeError)
      expect(port.banner).toHaveBeenCalledTimes(1);
    else expect(port.banner).toHaveBeenCalledTimes(2);
  },
);
it("F02 pending marker is written before network and interrupted pending restores uncertain", async () => {
  const journal = memoryMutationJournal();
  let resolve!: (id: string) => void;
  const port = {
    create: vi.fn(() => {
      expect(journal.read()?.phase).toBe("pending-create");
      return new Promise<string>((r) => {
        resolve = r;
      });
    }),
    banner: vi.fn(),
  };
  const running = createSubmission(port, journal).submit(input, null, () => {});
  expect(createSubmission(port, journal).snapshot().phase).toBe("uncertain");
  resolve("1");
  await running;
});
it("F02 same-actor contenders recheck under lock; deliberate new intent only after success", async () => {
  const journal = memoryMutationJournal();
  const port = { create: vi.fn().mockResolvedValue("1"), banner: vi.fn() };
  const first = createSubmission(port, journal),
    second = createSubmission(port, journal);
  await first.submit(input, null, () => {});
  await second.submit(input, null, () => {});
  expect(port.create).toHaveBeenCalledTimes(1);
  const third = createSubmission(port, journal);
  await third.startNew(() => {});
  await third.submit(input, null, () => {});
  expect(port.create).toHaveBeenCalledTimes(2);
});
it("F02 unresolved reset requires explicit verified reconciliation; known ID cannot be discarded", async () => {
  const journal = memoryMutationJournal();
  const port = {
    create: vi.fn().mockResolvedValue("1"),
    banner: vi.fn().mockRejectedValue(new TypeError("lost")),
  };
  const flow = createSubmission(port, journal);
  await flow.submit(input, file, () => {});
  await expect(flow.startNew(() => {})).rejects.toThrow();
  await expect(
    flow.reconcile(
      {
        outcome: "not-created",
        reference: "authorized verification",
        confirmed: true,
      },
      () => {},
    ),
  ).rejects.toThrow();
  await expect(
    flow.reconcile(
      { outcome: "completed", reference: "", confirmed: false },
      () => {},
    ),
  ).rejects.toThrow();
  await flow.reconcile(
    {
      outcome: "completed",
      workshopId: "1",
      reference: "authorized verification",
      confirmed: true,
    },
    () => {},
  );
  expect(flow.snapshot().phase).toBe("created");
});
it("F02 storage/Web Locks unavailable or corrupt marker never sends mutation", async () => {
  const port = { create: vi.fn(), banner: vi.fn() };
  vi.stubGlobal("localStorage", {
    getItem: () => null,
    setItem() {
      throw Error("storage blocked");
    },
    removeItem() {},
  });
  vi.stubGlobal("navigator", {});
  await createSubmission(port, browserMutationJournal("actor")).submit(
    input,
    null,
    () => {},
  );
  expect(port.create).not.toHaveBeenCalled();
  vi.stubGlobal("navigator", {
    locks: {
      request: async (
        _key: unknown,
        _options: unknown,
        fn: (lock: object) => unknown,
      ) => fn({}),
    },
  });
  await createSubmission(port, browserMutationJournal("actor")).submit(
    input,
    null,
    () => {},
  );
  expect(port.create).not.toHaveBeenCalled();
  expect(() => parseMarker("{broken")).toThrow();
  vi.unstubAllGlobals();
});

it("F02 pending actor A mutation stays unresolved through account switch/logout; actor B is isolated", async () => {
  const { createSessionController } = await import("../auth/session");
  const session = createSessionController(async (token) => ({
    id: token,
    email: "fixture@example.test",
    display_name: "Fixture",
    role: "organizer",
  }));
  await session.accept({ user: { id: "a" }, access_token: "a" });
  const ready = session.snapshot();
  if (ready.status !== "ready") throw Error();
  const a = memoryMutationJournal(),
    b = memoryMutationJournal();
  const port = {
    create: vi.fn(
      () =>
        new Promise<string>((_resolve, reject) =>
          ready.signal.addEventListener(
            "abort",
            () => reject(new Error("account changed")),
            { once: true },
          ),
        ),
    ),
    banner: vi.fn(),
  };
  const pending = createSubmission(port, a).submit(input, null, () => {});
  await session.accept({ user: { id: "b" }, access_token: "b" });
  await pending;
  session.clear();
  expect(createSubmission(port, a).snapshot().phase).toBe("uncertain");
  expect(createSubmission(port, b).snapshot().phase).toBe("idle");
  expect(port.create).toHaveBeenCalledTimes(1);
  expect(port.banner).not.toHaveBeenCalled();
});

it("R25-02 stale idle cannot adopt another tab banner retry; stale retry cannot create after clear", async () => {
  const journal = memoryMutationJournal();
  const port = { create: vi.fn().mockResolvedValue("7"), banner: vi.fn().mockRejectedValue(new ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "bad")) };
  const staleIdle = createSubmission(port, journal);
  await createSubmission(port, journal).submit(input, file, () => {});
  await staleIdle.submit(input, file, () => {});
  expect(port.create).toHaveBeenCalledTimes(1);
  expect(port.banner).toHaveBeenCalledTimes(1);
  expect(staleIdle.snapshot().phase).toBe("banner-retry");
  journal.clear(journal.read()!.intent);
  await staleIdle.submit(input, file, () => {});
  expect(port.create).toHaveBeenCalledTimes(1);
  expect(port.banner).toHaveBeenCalledTimes(1);
  expect(staleIdle.snapshot().phase).toBe("idle");
});
it("R25-02 stale reconciliation cannot downgrade same intent advanced to complete; stale startNew cannot clear successor", async () => {
  const journal = memoryMutationJournal();
  const port = { create: vi.fn().mockResolvedValue("7"), banner: vi.fn().mockRejectedValue(new TypeError("lost")) };
  const stale = createSubmission(port, journal);
  await stale.submit(input, file, () => {});
  const current = createSubmission(port, journal);
  await current.reconcile({outcome:"completed", reference:"trusted", confirmed:true}, () => {});
  await expect(stale.reconcile({outcome:"banner-rejected", reference:"old", confirmed:true}, () => {})).rejects.toThrow();
  expect(journal.read()!.phase).toBe("complete");
  const oldComplete = createSubmission(port, journal);
  await current.startNew(() => {});
  await current.submit(input, null, () => {});
  await expect(oldComplete.startNew(() => {})).rejects.toThrow();
  expect(journal.read()!.phase).toBe("complete");
});

it("R25-02 revision rejects stale retry after same intent returns to same phase", async () => {
  const journal = memoryMutationJournal();
  const port = { create: vi.fn().mockResolvedValue("7"), banner: vi.fn().mockRejectedValue(new ApiError(415,"UNSUPPORTED_MEDIA_TYPE","bad")) };
  const first=createSubmission(port,journal);
  await first.submit(input,file,()=>{});
  const stale=createSubmission(port,journal);
  const revision=journal.read()!.revision!;
  await first.submit(input,file,()=>{});
  expect(journal.read()!.revision).toBeGreaterThan(revision);
  await stale.submit(input,file,()=>{});
  expect(port.banner).toHaveBeenCalledTimes(2);
});

it("R25-02 rendered observation remains binding even if storage refresh runs before React updates the DOM", async () => {
  const journal=memoryMutationJournal();
  const port={create:vi.fn().mockResolvedValue("7"),banner:vi.fn().mockRejectedValue(new ApiError(415,"UNSUPPORTED_MEDIA_TYPE","bad"))};
  const stale=createSubmission(port,journal);
  const rendered=stale.snapshot().observation;
  await createSubmission(port,journal).submit(input,file,()=>{});
  stale.refresh(()=>{}); // workflow knows latest marker, caller still has old rendered action
  await stale.submit(input,file,()=>{},rendered);
  expect(port.banner).toHaveBeenCalledTimes(1);
  const retryObservation=stale.snapshot().observation;
  journal.write({...journal.read()!,phase:"complete"});
  stale.refresh(()=>{});
  await expect(stale.reconcile({outcome:"banner-rejected",reference:"old proof",confirmed:true},()=>{},retryObservation)).rejects.toThrow();
  expect(journal.read()!.phase).toBe("complete");
});
