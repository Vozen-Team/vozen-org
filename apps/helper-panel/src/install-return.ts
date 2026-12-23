// Discord sends the person back with ?installed=1 after adding Helper to a server.
// normalizePanelRoute() drops the query, so it is read first and kept until the panel has loaded.
let pending = false;

export function readInstallReturn(search: string = window.location.search): void {
  pending = new URLSearchParams(search).get('installed') === '1';
}

export function installReturnPending(): boolean {
  return pending;
}

export function clearInstallReturn(): void {
  pending = false;
}
