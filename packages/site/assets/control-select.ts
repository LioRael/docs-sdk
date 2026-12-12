import { createComponent, createMemo, For, merge } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Select as SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectLabel,
  SelectList,
  SelectItem,
} from "@ui-sdk/solid/select"

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
  description?: string
  lang?: string
}

export interface SelectProps {
  label: string
  items: readonly SelectOption[]
  value?: string | null
  displayValue?: string
  onValueChange(value: string | null, source: string): void
  leading?: JSX.Element
  showLabel?: boolean
  renderTrigger?: Parameters<typeof SelectTrigger>[0]["render"]
  triggerClass?: string
  triggerData?: Readonly<Partial<Record<`data-${string}`, string>>>
  valueClass?: string
  disabled?: boolean
  defaultOpen?: boolean
  renderOption?(option: SelectOption): JSX.Element
  popup?: Pick<
    Parameters<typeof SelectContent>[0],
    "class" | "side" | "align" | "sideOffset" | "alignOffset"
  >
}

export function Select(props: SelectProps) {
  if (typeof document !== "undefined") {
    const stylesheet = document.head.querySelector<HTMLLinkElement>("[data-docs-control-style]")
    if (stylesheet) {
      stylesheet.rel = "stylesheet"
      stylesheet.removeAttribute("data-docs-control-style")
    }
  }
  const items = createMemo(() => [...props.items])
  return createComponent(SelectRoot<string>, {
    virtualFocus: true,
    get disabled() {
      return props.disabled
    },
    get defaultOpen() {
      return props.defaultOpen
    },
    get items() {
      return items()
    },
    get value() {
      return props.value
    },
    onValueChange: (value, details) => props.onValueChange(value, details.source),
    get children() {
      return [
        props.showLabel &&
          createComponent(SelectLabel, {
            get children() {
              return props.label
            },
          }),
        createComponent(
          SelectTrigger,
          merge(() => props.triggerData ?? {}, {
            render: props.renderTrigger,
            get class() {
              return props.triggerClass
            },
            get "aria-label"() {
              return props.label
            },
            get children() {
              return [
                props.leading,
                createComponent(SelectValue, {
                  get class() {
                    return props.valueClass
                  },
                  get children() {
                    return props.displayValue
                  },
                }),
              ]
            },
          }),
        ),
        createComponent(SelectContent, {
          alignItemWithTrigger: false,
          get class() {
            return props.popup?.class
          },
          get side() {
            return props.popup?.side
          },
          get align() {
            return props.popup?.align ?? "start"
          },
          get sideOffset() {
            return props.popup?.sideOffset
          },
          get alignOffset() {
            return props.popup?.alignOffset
          },
          get children() {
            return createComponent(SelectList, {
              get children() {
                return For({
                  get each() {
                    return props.items
                  },
                  keyed: (choice) => choice.value,
                  children: (choice) => {
                    const label = () => choice().label
                    return createComponent(SelectItem<string>, {
                      get value() {
                        return choice().value
                      },
                      get label() {
                        return label()
                      },
                      get "aria-label"() {
                        return label()
                      },
                      get lang() {
                        return choice().lang
                      },
                      get disabled() {
                        return choice().disabled
                      },
                      get children() {
                        return props.renderOption ? props.renderOption(choice()) : label()
                      },
                    })
                  },
                })
              },
            })
          },
        }),
      ]
    },
  })
}
