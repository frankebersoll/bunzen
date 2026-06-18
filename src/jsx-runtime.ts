/**
 * jsx-runtime.ts – Vue JSX-Runtime für MDX.
 *
 * @mdx-js/mdx generiert React-artiges JSX. Für Vue-Komponenten werden children
 * als 3. Argument an createVNode übergeben → default <slot> in Button etc. wird befüllt.
 * Kein children-Prop mehr (vermeidet Slot-Probleme).
 *
 * Verwendung: jsxImportSource in mdx-plugin zeigt auf dieses Verzeichnis.
 */

import { Fragment, createVNode } from "vue";
import { jsx as vueJsx, jsxs as vueJsxs } from "vue/jsx-runtime";

export { Fragment };

function isComponent(type: unknown): boolean {
  return typeof type === "function" || (typeof type === "object" && type !== null);
}

function componentVNode(type: any, props: any = {}, children: any, key?: string): any {
  const finalProps = { ...props };
  if (key) finalProps.key = key;
  return createVNode(type, finalProps, children);
}

export function jsx(type: any, props: any, key?: string): any {
  if (!isComponent(type)) return vueJsx(type, props, key);

  if (!props) return componentVNode(type, {}, undefined, key);
  const { children, ...rest } = props;
  return componentVNode(type, rest, children, key);
}

export function jsxs(type: any, props: any, key?: string): any {
  if (!isComponent(type)) return vueJsxs(type, props, key);

  if (!props) return componentVNode(type, {}, undefined, key);
  const { children, ...rest } = props;
  return componentVNode(type, rest, children, key);
}
