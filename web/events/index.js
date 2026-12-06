// A tiny event bus: modules announce facts (ids, plain data) and never call each other.
export function createEvents() {
  const handlers = new Map();
  return {
    on(name, handler) {
      if (!handlers.has(name)) handlers.set(name, new Set());
      handlers.get(name).add(handler);
      return () => handlers.get(name).delete(handler);
    },
    emit(name, data) {
      for (const handler of [...(handlers.get(name) || [])]) handler(data);
    },
  };
}
