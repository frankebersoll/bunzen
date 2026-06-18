<script setup lang="ts">
defineProps<{
  background?: string;
  logo?: string;
  id?: string;
}>();
</script>

<template>
  <section class="hero" :id="id">
    <div class="hero-bg">
      <img v-if="background" :src="background" alt="" />
    </div>
    <div class="hero-logo">
      <img v-if="logo" :src="logo" alt="Logo" />
    </div>
    <div class="hero-overlay">
      <slot name="overlay"></slot>
      <slot></slot>
    </div>
    <nav class="hero-navbar">
      <slot name="navbar"></slot>
    </nav>
  </section>
</template>

<style scoped>
.hero {
  position: relative;
  width: 100%;
  height: 100vh;
  min-height: 40rem;
  overflow: hidden;
}

.hero-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}

.hero-bg img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.hero-logo {
  position: absolute;
  top: 2rem; /* h-top */
  left: 3rem; /* v-left */
  z-index: 3;
}

.hero-logo img {
  height: 3.5rem;
  width: auto;
}

.hero-overlay {
  position: absolute;
  left: 3rem; /* h-left */
  top: 50%; /* v-center */
  transform: translateY(-50%);
  z-index: 2;
  background: rgba(255, 255, 255, 0.5); /* opacity-50, helle Box */
  padding: 2.5rem 3rem;
  border-radius: 0.5rem;
  max-width: 42rem;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.15);
}

.hero-navbar {
  position: absolute;
  top: 2rem; /* v-top */
  right: 3rem; /* h-right */
  z-index: 3;
  display: flex;
  gap: 2rem;
}

.hero-navbar a {
  color: #fff;
  text-decoration: none;
  font-size: 0.95rem;
  text-transform: uppercase;
  letter-spacing: 1px;
}
</style>
