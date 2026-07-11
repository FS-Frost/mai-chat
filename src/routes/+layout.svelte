<script>
    import "./styles.css";
</script>

<div class="app">
    <slot />
</div>

<style>
    .app {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100vh;
        overflow: hidden;
        box-sizing: border-box;
    }
</style>