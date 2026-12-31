export interface SharePageProps {
  url: string
  className: string
  label: string
  copyLink: string
  close: string
  copied: string
  failed: string
}

export function shareProps(
  button: HTMLElement,
  labels: { copied: string; copyFailed: string },
): SharePageProps {
  return {
    url: button.dataset.docsSharePage!,
    className: button.className,
    label: button.textContent!,
    copyLink: button.dataset.copyLink!,
    close: button.dataset.close!,
    copied: labels.copied,
    failed: labels.copyFailed,
  }
}
