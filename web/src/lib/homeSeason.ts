export function offseasonHome(raw: string, s4Games: number) {
  return s4Games === 0 && /^(?:#(?:s4-)?(?:home|overview)?)?$/.test(raw);
}
