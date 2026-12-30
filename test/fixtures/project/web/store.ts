export enum Kind { A = 'a', B = 'b' }
export interface Repo<T> { find(id: string): T }
export class Store implements Repo<Kind> {
  constructor(private readonly logger: Logger) {}
  find(id: string): Kind { return Kind.A; }
}
export class Logger { log(message: string) {} }
