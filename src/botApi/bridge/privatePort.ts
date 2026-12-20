let pendingPort: MessagePort | null = null

export function offerPrivateBridgePort(port: MessagePort): void {
  pendingPort = port
}

export function takePrivateBridgePort(): MessagePort | null {
  const port = pendingPort
  pendingPort = null
  return port
}
