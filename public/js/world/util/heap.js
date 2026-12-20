// Binary min-heaps used by path finding and flood fills.

// binary min-heap of node ids keyed by priority
export class RHeap {
  constructor() { this.id = []; this.k = []; }
  get size() { return this.id.length; }
  push(v, key) {
    const I = this.id, K = this.k; let i = I.length; I.push(v); K.push(key);
    while (i > 0) { const p = (i - 1) >> 1; if (K[p] <= key) break; I[i] = I[p]; K[i] = K[p]; i = p; }
    I[i] = v; K[i] = key;
  }
  pop() {
    const I = this.id, K = this.k, top = I[0], lv = I.pop(), lk = K.pop(), n = I.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= lk) break; I[i] = I[c]; K[i] = K[c]; i = c; }
      I[i] = lv; K[i] = lk;
    }
    return top;
  }
}

export class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(v, k) {
    const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v);
    while (i > 0) { const p = (i - 1) >> 1; if (V[p] <= v) break; K[i] = K[p]; V[i] = V[p]; i = p; }
    K[i] = k; V[i] = v;
  }
  pop() {
    const K = this.k, V = this.v, top = K[0], lk = K.pop(), lv = V.pop(), n = K.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1; if (c >= n) break;
        if (c + 1 < n && V[c + 1] < V[c]) c++;
        if (V[c] >= lv) break;
        K[i] = K[c]; V[i] = V[c]; i = c;
      }
      K[i] = lk; V[i] = lv;
    }
    return top;
  }
}

