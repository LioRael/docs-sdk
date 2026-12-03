import "server-only"

export function status() {
  return process.env.AUTHOR_SERVER_RENDER ? "Request host" : "Compiled on the server"
}
