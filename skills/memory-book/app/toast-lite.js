/*
  The toasts without React: the same small API as toast.jsx (Sonner), for the Memory Book skill, where the
  page must stay plain, readable files. One toast at a time at the top centre; it slides in and out.
*/
export function mountToaster(host) {
  Object.assign(host.style, { position: "absolute", left: "50%", top: "24px", transform: "translateX(-50%)", zIndex: 250, display: "grid", justifyItems: "center", pointerEvents: "none" })
  const shown = new Map()
  const out = (node) => node.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px) scale(0.97)" }], { duration: 220, easing: "cubic-bezier(0.4, 0, 1, 1)" }).finished.then(() => node.remove(), () => node.remove())
  return {
    show(id, node) {
      for (const [k, n] of shown) { shown.delete(k); out(n) }
      node.style.gridArea = "1 / 1"
      host.append(node); shown.set(id, node)
      node.animate([{ opacity: 0, transform: "translateY(-14px) scale(0.96)" }, { opacity: 1, transform: "none" }], { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
    },
    hide(id) { const n = shown.get(id); if (n) { shown.delete(id); out(n) } },
    clear() { for (const [k, n] of shown) { shown.delete(k); out(n) } },
  }
}
