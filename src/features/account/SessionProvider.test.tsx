// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useSession, SessionProvider, type SessionValue } from "./SessionProvider"
import { accountApi } from "./api"

vi.mock("./api", () => ({
  accountApi: { login: vi.fn(), me: vi.fn() },
}))

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true

let container: HTMLDivElement
let root: Root | undefined
let session: SessionValue

function Probe() {
  session = useSession()
  return null
}

async function mount() {
  container = document.createElement("div")
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(
      <SessionProvider>
        <Probe />
      </SessionProvider>,
    )
  })
}

describe("saved accounts", () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.mocked(accountApi.me).mockResolvedValue({ id: "a", username: "ada" })
  })

  afterEach(async () => {
    await act(async () => root?.unmount())
    container?.remove()
    vi.clearAllMocks()
  })

  it("remembers the attempted username after bad credentials", async () => {
    vi.mocked(accountApi.login).mockRejectedValueOnce(new Error("bad credentials"))
    await mount()
    await act(async () => {
      expect(await session.signIn("admin", "wrong")).toBe(false)
    })

    const hint = JSON.parse(
      sessionStorage.getItem("technocom.failedLogins") ?? "[]",
    )
    expect(hint[0].username).toBe("admin")
  })

  it("switches back to a remembered account without another login", async () => {
    vi.mocked(accountApi.login).mockResolvedValueOnce({
      token: "ada-token",
      user: { id: "a", username: "ada", fullName: "Ada Lovelace" },
    })
    await mount()
    await act(async () => {
      await session.signIn("ada", "pw")
    })

    vi.mocked(accountApi.login).mockResolvedValueOnce({
      token: "sam-token",
      user: { id: "b", username: "sam", fullName: "Sam Lee" },
    })
    await act(async () => {
      await session.signIn("sam", "pw")
    })
    expect(session.accounts).toHaveLength(2)

    await act(async () => session.switchAccount("a"))
    expect(session.user?.username).toBe("ada")
    expect(localStorage.getItem("sales_portal_jwt")).toBe("ada-token")

    await act(async () => session.switchAccount("b"))
    expect(session.user?.username).toBe("sam")

    await act(async () => session.signOut())
    expect(session.authenticated).toBe(false)
    expect(session.accounts).toHaveLength(2)
  })
})
