<script>
  import { onDestroy } from "svelte"
  let value = $state(0)
  onDestroy(() => window.dispatchEvent(new Event("disposed-svelte")))
</script>
<button onclick={() => value++}>svelte {value}</button>
