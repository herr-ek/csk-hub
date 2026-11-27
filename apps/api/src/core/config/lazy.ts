/** Stands in for the object `create` returns, and calls `create` on first use. */
export function lazy<T extends object>(create: () => T): T {
  let created: T | undefined
  function target(): T {
    created ??= create()
    return created
  }
  return new Proxy({} as T, {
    get(_, property) {
      const object = target()
      const value = Reflect.get(object, property)
      // Methods must run against the real object, not this stand-in.
      return typeof value === "function" ? value.bind(object) : value
    },
    set: (_, property, value) => Reflect.set(target(), property, value),
    has: (_, property) => Reflect.has(target(), property),
    ownKeys: () => Reflect.ownKeys(target()),
    getOwnPropertyDescriptor(_, property) {
      const descriptor = Reflect.getOwnPropertyDescriptor(target(), property)
      // A proxy may only report a property its own empty target lacks as configurable.
      return descriptor && { ...descriptor, configurable: true }
    },
    // Drizzle recognises its own classes through the prototype chain.
    getPrototypeOf: () => Reflect.getPrototypeOf(target())
  })
}
