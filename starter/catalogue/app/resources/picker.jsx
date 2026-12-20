"use client";

import { useRouter } from "next/navigation";
import {
  createDimensionSelectModel,
  DimensionSelectParts as Select,
} from "@docs-sdk-dev/react/dimension-picker";
import { filters } from "../../catalogue.config.mjs";

export function Picker({ selection }) {
  const router = useRouter();
  return Object.entries(filters).map(([key, options]) => {
    const label = key === "category" ? "Category" : "Framework";
    const model = createDimensionSelectModel(
      Object.entries({ all: "All", ...options }).map(([value, name]) => ({
        value,
        label: name,
        available: true,
        current: value === selection[key],
      })),
    );
    return (
      <Select.Root
        key={key}
        items={model.items}
        value={model.value}
        onValueChange={(value) =>
          model.select(value, (selected) => {
            const url = new URL(location.href);
            if (selected === "all") url.searchParams.delete(key);
            else url.searchParams.set(key, selected);
            router.push("/resources" + url.search, { scroll: false });
          })
        }
      >
        <Select.Trigger aria-label={label} data-docs-select-trigger="">
          <span className="islands-dimension-label" aria-hidden="true">
            {label}
          </span>
          <Select.Value />
        </Select.Trigger>
        <Select.Content
          align="start"
          alignItemWithTrigger={false}
          sideOffset={4}
          className="docs-control-menu docs-control-menu--dimension"
          data-docs-select-options=""
        >
          <Select.Options>
            {model.items.map((item) => (
              <Select.Option
                key={item.value}
                value={item.value}
                label={item.label}
                disabled={item.disabled}
              >
                {item.label}
              </Select.Option>
            ))}
          </Select.Options>
        </Select.Content>
      </Select.Root>
    );
  });
}
