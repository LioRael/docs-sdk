export const view = {
  name: "reference",
  context: {},
  reads: [],
  nodes: [
    {
      id: "guides",
      kind: "group",
      title: "Framework",
      children: [
        {
          id: "code",
          kind: "document",
          title: "Code Block",
          document: "framework/components/code/code-block",
          route: "/framework/components/code/code-block/",
        },
        {
          id: "tabs",
          kind: "document",
          title: "Tabs",
          document: "framework/components/disclosure/tabs",
          route: "/framework/components/disclosure/tabs/",
        },
      ],
    },
  ],
}
