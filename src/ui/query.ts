export function queryValue(value: string | string[] | undefined) {
  return typeof value === 'string' ? value : '';
}
