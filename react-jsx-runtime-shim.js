const R = window.React;
const jsx = (type, props, key) => {
  const { children, ...rest } = props || {};
  if (key !== undefined) rest.key = key;
  return R.createElement(type, rest, children);
};
export { jsx, jsx as jsxs, jsx as jsxDEV };
export const Fragment = R.Fragment;
