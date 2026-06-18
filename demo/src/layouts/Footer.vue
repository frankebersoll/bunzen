<script setup lang="ts">
defineProps<{
  style?: string;
  id?: string;
}>();
</script>

<template>
  <footer class="footer-section" :id="id">
    <div class="split-layout split-footer">
      <div class="col col-left">
        <slot name="left"></slot>
      </div>
      <div class="col col-mid text-center">
        <slot name="middle"></slot>
      </div>
      <div class="col col-right text-right">
        <slot name="right"></slot>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.footer-section {
  background-color: #0a1f2e;
  color: #ffffff;
  padding: 4rem 2rem;
}

.split-layout {
  display: flex;
  flex-wrap: wrap;
  gap: 3rem;
  max-width: 1100px;
  margin: 0 auto;
  justify-content: space-between;
}

.col {
  flex: 1;
  min-width: 200px;
}

.col-left {
  text-align: left;
}

.col-mid {
  text-align: center;
}

.col-right {
  text-align: right;
}

.footer-section p {
  margin-bottom: 0.75rem;
  opacity: 0.9;
}

.footer-section a {
  color: inherit;
  text-decoration: none;
}

.footer-section a:hover {
  text-decoration: underline;
}

@media (max-width: 640px) {
  .split-layout {
    flex-direction: column;
    text-align: center;
    gap: 2rem;
  }
  .col-right {
    text-align: center;
  }
}
</style>
