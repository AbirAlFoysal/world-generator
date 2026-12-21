// Entering 3D Street View (the 3D module is loaded on first use).

import { SeedRender } from '../render/index.js';
import { detailBox } from './context.js';
import { planTip } from './floorplans.js';
import { invalidate, world } from './map.js';

// ------------------------------------------------------------------ 3D Street View (street3d.js is only loaded when first used)
export let svDrop = false, svOpen = false, svTipT = null;
const svBtn = document.getElementById('svBtn'), svTip = document.getElementById('svTip');
export function svSetDrop(on) {
  svDrop = on; document.body.classList.toggle('svdrop', on); svBtn.classList.toggle('on', on);
  svTip.textContent = 'Click a spot on the map to drop into Street View · Esc cancels';
}
function svToast(t, ms = 5000) { svTip.textContent = t; svTip.classList.add('show'); clearTimeout(svTipT); svTipT = setTimeout(() => svTip.classList.remove('show'), ms); }
svBtn.addEventListener('click', () => svSetDrop(!svDrop));
let svLoading = null, Street3D = null;   // the 3D module, imported on first use
function loadStreet3D() {
  if (Street3D) return Promise.resolve();
  if (!svLoading) svLoading = import('../street3d/index.js').then(m => { Street3D = m.Street3D; }, err => {
    svLoading = null;
    throw new Error('could not load the 3D module: ' + err.message);
  });
  return svLoading;
}
export async function enterStreetView(wx, wy, yaw) {
  svSetDrop(false);
  if (!world || svOpen) return;
  svOpen = true;
  svToast('Loading Street View…', 20000);
  try {
    await loadStreet3D();
    detailBox.style.display = 'none'; planTip.style.display = 'none';
    Street3D.open({ world, x: wx, y: wy, yaw, render: SeedRender, onClose: () => { svOpen = false; invalidate(); } });
    svTip.classList.remove('show');
  } catch (err) {
    svOpen = false;
    console.error(err);
    svToast('Street View could not start: ' + err.message, 7000);
  }
}
window.enterStreetView = enterStreetView;

