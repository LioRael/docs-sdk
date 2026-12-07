import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  createConnection,
  DidChangeWatchedFilesNotification,
  LSPErrorCodes,
  PositionEncodingKind,
  ResponseError,
  TextDocuments,
  TextDocumentSyncKind,
  type InitializeResult,
} from "vscode-languageserver/node"
import { TextDocument } from "vscode-languageserver-textdocument"
import type { createLanguageService } from "./lsp-service.js"

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string }

/** Bind the documentation language service to an editor over LSP stdio. */
export function serveLsp(options: { root?: string; cwd: string }) {
  const connection = createConnection(process.stdin, process.stdout)
  const documents = new TextDocuments(TextDocument)
  const report = (error: unknown) => {
    process.stderr.write(`docs-sdk lsp: ${error instanceof Error ? error.stack : String(error)}\n`)
  }
  let service: ReturnType<typeof createLanguageService> | undefined
  let serviceOptions: Parameters<typeof createLanguageService>[0]
  const language = () =>
    (service ??= import("./lsp-service.js").then((sdk) =>
      sdk.createLanguageService(serviceOptions),
    ))
  let watchRegistration = false

  connection.onInitialize((params): InitializeResult => {
    const folder = params.workspaceFolders?.[0]?.uri ?? params.rootUri
    const root =
      options.root ??
      (folder?.startsWith("file:") ? fileURLToPath(folder) : (params.rootPath ?? options.cwd))
    const workspace = params.capabilities?.workspace
    const versionedEdits = !!workspace?.workspaceEdit?.documentChanges
    watchRegistration = !!workspace?.didChangeWatchedFiles?.dynamicRegistration
    serviceOptions = {
      root,
      snippets: !!params.capabilities?.textDocument?.completion?.completionItem?.snippetSupport,
      versionedEdits,
      resourceOperations: workspace?.workspaceEdit?.resourceOperations ?? [],
      publish: (params) => connection.sendDiagnostics(params),
      report,
    }
    return {
      capabilities: {
        positionEncoding: PositionEncodingKind.UTF16,
        textDocumentSync: {
          openClose: true,
          change: TextDocumentSyncKind.Incremental,
          save: { includeText: false },
        },
        completionProvider: { triggerCharacters: ["/", "#", "<", " ", "(", '"', ":"] },
        hoverProvider: true,
        definitionProvider: true,
        referencesProvider: true,
        ...(versionedEdits && {
          codeActionProvider: true,
          renameProvider: { prepareProvider: true },
        }),
      },
      serverInfo: { name: "docs-sdk", version },
    }
  })
  connection.onInitialized(() => {
    if (watchRegistration)
      void connection.client
        .register(DidChangeWatchedFilesNotification.type, {
          watchers: [
            { globPattern: "**/*.{md,mdx,json,ts,tsx,js,mjs,cjs,mts,cts,yaml,yml,css}" },
            { globPattern: "public/**" },
          ],
        })
        .catch(report)
  })
  connection.onDidChangeWatchedFiles(async ({ changes }) => {
    // With no open document there is no semantic snapshot to invalidate.
    if (service) (await service).watchedFiles(changes.map(({ uri }) => uri))
  })
  connection.onCompletion(async (params) => (await language()).complete(params))
  connection.onHover(async (params) => (await language()).hover(params))
  connection.onDefinition(async (params) => (await language()).definition(params))
  connection.onReferences(async (params) => (await language()).references(params))
  connection.onCodeAction(async (params) => (await language()).codeActions(params))
  connection.onPrepareRename(async (params) => (await language()).prepareRename(params))
  connection.onRenameRequest(async (params) => {
    try {
      return await (await language()).rename(params)
    } catch (error) {
      const { renameFailure } = await import("./lsp-service.js")
      const { message, data } = renameFailure(error)
      throw new ResponseError(LSPErrorCodes.RequestFailed, message, data)
    }
  })
  connection.onShutdown(async () => (await service)?.stop())
  documents.onDidOpen(({ document }) => {
    const { uri, version } = document
    const text = document.getText()
    void language()
      .then((sdk) => sdk.open(uri, version, text))
      .catch(report)
  })
  documents.onDidChangeContent(({ document }) => {
    const { uri, version } = document
    const text = document.getText()
    void language()
      .then((sdk) => sdk.change(uri, version, text))
      .catch(report)
  })
  documents.onDidSave(() => void service?.then((sdk) => sdk.save()).catch(report))
  documents.onDidClose(
    ({ document: { uri } }) => void service?.then((sdk) => sdk.close(uri)).catch(report),
  )
  documents.listen(connection)
  connection.listen()
}
