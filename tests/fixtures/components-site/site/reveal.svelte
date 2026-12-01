<script lang="ts">
  import type { Snippet } from "svelte"

  let { title, children }: { title: string; children?: Snippet } = $props()
  let open = $state(false)
</script>

<section class="reveal">
  <button type="button" aria-expanded={open} onclick={() => (open = !open)}>{title}</button>
  {#if open}
    <div class="reveal-body">{@render children?.()}</div>
  {/if}
</section>
