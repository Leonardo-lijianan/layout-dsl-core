import { makeError } from "../adc/error/make.js";

// 语义化构造器：keyword 决定 KEYWORD_HINT 查表文案
const errUnknownComponent = (path: string, type: string) =>
  makeError(path, `component类型 ${type} 不存在`, { keyword: 'componentExists', params: { type } });

const errDictNotFound = (path: string, dict: string) =>
  makeError(path, `字典 ${dict} 不存在`, { keyword: 'dictExists', params: { dict } });

export { errUnknownComponent, errDictNotFound };
