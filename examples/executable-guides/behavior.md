# Check manual tab activation

Open the Reader panel. Move focus to Author with the right arrow key.
The panel should stay on Reader until you press Enter.

```json docs-interact
{
  "example": "audience-tabs",
  "actions": [
    { "action": "click", "role": "tab", "name": "Reader" },
    { "action": "press", "role": "tab", "name": "Reader", "value": "ArrowRight" },
    { "action": "focused", "role": "tab", "name": "Author" },
    { "action": "text", "role": "tabpanel", "value": "Browse the published guide" },
    { "action": "press", "role": "tab", "name": "Author", "value": "Enter" },
    { "action": "text", "role": "tabpanel", "value": "Edit a source page" }
  ]
}
```
