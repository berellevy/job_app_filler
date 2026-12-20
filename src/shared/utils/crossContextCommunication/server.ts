import { ServerCallback, RequestEvent } from '../types';

class NotFoundError extends Error {}

const sendEvent = (eventName: string, detail: unknown) => {
  const event = new CustomEvent(eventName, { detail });
  document.dispatchEvent(event);
};

/**
 * Communicate reliably between a contentScript and a script injected
 * into the webpage (web_accessible_resources).
 */
export class Server {
  url: string;
  private methods: { [methodName: string]: ServerCallback } = {};

  constructor(url: string) {
    this.url = url;
    this.methods = {};
    document.addEventListener(this.url, (event: Event) => {
      void this.handleRequest(event as RequestEvent);
    });
  }

  private async handleRequest(e: RequestEvent) {
    const { requestId, methodName, data } = e.detail ?? {};
    if (!requestId || !methodName) {
      return;
    }
    let result: unknown;
    let ok = true;
    try {
      result = await this.dispatch(methodName, data);
    } catch (err) {
      if (err instanceof NotFoundError) {
        result = { message: `method '${methodName}' not found` };
        ok = false;
      } else {
        const error = err as { message?: string; stack?: string };
        result = { message: error.message, stack: error.stack };
        ok = false;
      }
    }

    this.sendResponse(requestId, ok, result);
  }

  private dispatch(methodName: string, data?: unknown) {
    if (!(methodName in this.methods)) {
      throw new NotFoundError();
    }
    return this.methods[methodName](data);
  }

  private sendResponse(requestId: string, ok: boolean, data?: unknown): void {
    sendEvent(requestId, { ok, data });
  }

  public register(methodName: string, callback: ServerCallback) {
    if (methodName in this.methods) {
      throw new Error(`A method named ${methodName} already exists.`);
    }
    this.methods[methodName] = callback;
  }
}
