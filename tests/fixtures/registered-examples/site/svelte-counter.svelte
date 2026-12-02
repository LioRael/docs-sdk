<script>
  import { onDestroy } from "svelte"
  let { docsContext } = $props()
  let radius = $state()
  $effect(() => {
    if (!docsContext) return
    radius = docsContext.get("radius")
    return docsContext.subscribe("radius", next => radius = next)
  })
  let value = $state(0)
  onDestroy(() => window.dispatchEvent(new Event("disposed-svelte")))
</script>
<output>svelte radius {radius}</output>
<button onclick={() => value++}>svelte {value}</button>
