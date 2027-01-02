<!-- The edit page inside the parts of the layout that it needs -->
<script lang="ts">
	import { Tooltip } from 'bits-ui';
	import EditPage from './+page.svelte';
</script>

<Tooltip.Provider>
	<EditPage />
</Tooltip.Provider>
