import { ResponseBody } from '../types';
import { v4 as uuid4 } from 'uuid';

const sendEvent = (eventName: string, detail: unknown) => {
  const event = new CustomEvent(eventName, { detail });
  document.dispatchEvent(event);
};

export class Client {
  url: string;

  constructor(url: string) {
    this.url = url;
  }

  public send<ResponseData = unknown>(
    methodName: string,
    data?: unknown,
    timeout: number = 5000,
  ): Promise<ResponseBody<ResponseData>> {
    const requestId = uuid4();
    return new Promise<ResponseBody<ResponseData>>((resolve, reject) => {
      let settled = false;

      const cleanup = () => {
        document.removeEventListener(requestId, eventHandler);
        clearTimeout(timer);
      };

      const eventHandler = (event: Event) => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        resolve((event as CustomEvent<ResponseBody<ResponseData>>).detail);
      };

      document.addEventListener(requestId, eventHandler);
      this.sendRequest(requestId, methodName, data);

      const timer = setTimeout(() => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        reject(new Error(`Timeout: ${timeout} ms`));
      }, timeout);
    });
  }

  private sendRequest(requestId: string, methodName: string, data?: unknown) {
    sendEvent(this.url, { requestId, methodName, data });
  }
}
