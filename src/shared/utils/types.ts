export type miliseconds = number;
export type Callback<T> = (() => T) | (() => Promise<T>);

export interface AnswerData {
  [pageName: string]: {
    [sectionName: string]: {
      [fieldType: string]: {
        [fieldName: string]: string;
      };
    };
  };
}

export interface LocalStorage {
  answers?: AnswerData;
  answers106?: {
    [key: string]: unknown;
  };
}

export type FieldPath = {
  page?: string;
  section: string;
  fieldType: string;
  fieldName: string;
};

export type Answer<T = any> = {
  answer: T;
  path: FieldPath | null;
  hasAnswer?: boolean;
  matchType?: string;
  id?: number;
};

export type RequestBody<Data = unknown> = {
  requestId: string;
  methodName: string;
  data?: Data;
};

export type RequestParams = {
  target: string;
} & RequestBody;

export interface RequestEvent<T = unknown> extends CustomEvent {
  detail: RequestBody<T>;
}

export type ResponseParams = {
  requestId: string;
} & ResponseBody;

export type ResponseBody<ResponseData = unknown> = {
  ok: boolean;
  data?: ResponseData;
};

export type ServerCallback = (params?: any) => Promise<any> | any;
