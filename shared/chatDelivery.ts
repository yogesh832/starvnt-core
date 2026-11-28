// Keep each conversation's requests ordered while its UI stays responsive.
// Different conversations do not block each other.
const queues = new Map<string, Promise<unknown>>();
export function queueChatDelivery<T>(key: string, deliver: () => Promise<T>): Promise<T> {
  const previous = queues.get(key) || Promise.resolve();
  const task = previous.catch(() => undefined).then(deliver);
  queues.set(key, task);
  const cleanup = () => { if (queues.get(key) === task) queues.delete(key); };
  void task.then(cleanup, cleanup);
  return task;
}
