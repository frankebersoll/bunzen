<script setup lang="ts">
defineProps<{
  style?: string;
  image?: string;
  imageSide?: string;
  id?: string;
}>();
</script>

<template>
  <section :class="['section', style || 'hell']" :id="id">
    <div v-if="$slots.default" class="section-header">
      <slot></slot>
    </div>
    <div class="split-layout">
      <div :class="['col col-left', image && imageSide === 'left' ? 'col-img' : 'col-text']">
        <img
          v-if="image && imageSide === 'left'"
          :src="image"
          alt=""
          class="w-full h-full object-cover"
        />
        <slot v-else name="left"></slot>
      </div>
      <div :class="['col col-right', image && imageSide === 'right' ? 'col-img' : 'col-text']">
        <img
          v-if="image && imageSide === 'right'"
          :src="image"
          alt=""
          class="w-full h-full object-cover"
        />
        <slot v-else name="right"></slot>
      </div>
    </div>
  </section>
</template>

<style scoped>
.section {
  width: 100%;
}

.section.hell {
  background-color: #ffffff;
}

.section.dunkel {
  background-color: #183f5e;
  color: #ffffff;
}

.section-header {
  text-align: center;
  padding: 4rem 2rem 2rem;
  font-size: 1.75rem;
}

.split-layout {
  display: flex;
  flex-direction: column;
}

@media (min-width: 768px) {
  .split-layout {
    flex-direction: row;
  }
}

.col {
  flex: 1;
  padding: 4rem 3rem;
  display: flex;
  align-items: center;
  min-height: 28rem;
}

.col-img {
  padding: 0 !important;
  overflow: hidden;
}

.col-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.split-layout .col-text h2,
.split-layout .col-text h3 {
  margin-bottom: 1.5rem;
  line-height: 1.3;
}
</style>
