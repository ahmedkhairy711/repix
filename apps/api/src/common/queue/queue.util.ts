/** Separates environments sharing one Redis, so test workers never take development jobs. */
export function queuePrefix(nodeEnv: string): string {
  return `repix-${nodeEnv}`;
}

/** BullMQ waits for a first connection on `add`, which client options cannot cut short. */
export async function withTimeout<T>(work: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(message));
    }, ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
