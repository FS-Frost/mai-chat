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
        /* dvh excludes the mobile browser chrome, so the input bar isn't hidden behind it */
        height: 100dvh;
        overflow: hidden;
        box-sizing: border-box;
    }
</style>