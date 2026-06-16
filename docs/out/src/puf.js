export class Variable {
    id;
    value;
    isBound;
    static create(id) { return new Variable(id); }
    constructor(id, value, isBound = false) {
        this.id = id;
        this.value = value;
        this.isBound = isBound;
    }
    bind(v) {
        if (this.isBound)
            throw new Error('Variable.bind: binding already bound variable.');
        return new Variable(this.id, v, true);
    }
}
export class EphemeralUnionFind {
    ranks;
    parents;
    constructor(initialCapacity = 10) {
        const rs = this.ranks = new Array(initialCapacity);
        const ps = this.parents = new Array(initialCapacity);
        for (let i = 0; i < initialCapacity; ++i) {
            rs[i] = 0;
            ps[i] = Variable.create(i);
        }
    }
    grow(newSize) {
        const rs = this.ranks;
        const ps = this.parents;
        const len = rs.length;
        rs.length = newSize;
        ps.length = newSize;
        newSize = Math.max(2 * len, newSize);
        for (let i = len; i < newSize; ++i) {
            rs[i] = 0;
            ps[i] = Variable.create(i);
        }
    }
    find(id) {
        if (id > this.parents.length) {
            this.grow(id + 1);
            return this.parents[id];
        }
        else {
            return this.findAux(id);
        }
    }
    findAux(i) {
        const v = this.parents[i];
        const fi = v.id;
        if (fi === i) {
            return v;
        }
        else {
            return this.parents[i] = this.findAux(fi);
        }
    }
    bindValue(id, value) {
        const v = this.find(id);
        if (v.isBound)
            throw new Error('EphemeralUnionFind.bindValue: binding to variable that is already bound.');
        this.parents[v.id] = v.bind(value);
        return this;
    }
    bindVariable(x, y) {
        const vx = this.find(x);
        if (vx.isBound)
            throw new Error('EphemeralUnionFind.bindVariable: binding to variable that is already bound.');
        const vy = this.find(y);
        const cx = vx.id;
        const cy = vy.id;
        if (cx !== cy) {
            const rx = this.ranks[cx];
            const ry = this.ranks[cy];
            if (rx > ry) {
                this.parents[cy] = vy.isBound ? vx.bind(vy.value) : vx;
            }
            else if (rx < ry) {
                this.parents[cx] = vy;
            }
            else {
                this.ranks[cy]++;
                this.parents[cx] = vy;
            }
        }
        return this;
    }
}
class ArrayCell {
    contents;
    constructor(contents) {
        this.contents = contents;
    }
    get(index) { return this.contents.get(this, index); }
    getUnsafe(index) { return this.contents.getUnsafe(this, index); }
    set(index, value) {
        this.contents.reroot(this);
        return this.contents.set(this, index, value);
    }
}
class PersistentImmediateArray {
    baseArray;
    init;
    constructor(baseArray, init) {
        this.baseArray = baseArray;
        this.init = init;
        const len = baseArray.length;
        for (let i = 0; i < len; ++i) {
            baseArray[i] = init(i);
        }
    }
    grow(newSize) {
        const arr = this.baseArray;
        const len = arr.length;
        newSize = Math.min(2 * len, newSize);
        arr.length = newSize;
        for (let i = len; i < newSize; ++i) {
            arr[i] = this.init(i);
        }
    }
    get(_cell, index) {
        const arr = this.baseArray;
        if (index >= arr.length) {
            this.grow(index + 1);
        }
        return arr[index];
    }
    getUnsafe(_cell, index) {
        return this.baseArray[index];
    }
    set(cell, index, value) {
        const arr = this.baseArray;
        const old = arr[index];
        arr[index] = value;
        const res = new ArrayCell(this);
        cell.contents = new DiffArray(index, old, res);
        return res;
    }
    reroot(_cell) { }
    rerootAux(i, v, t, t2) {
        const v2 = this.baseArray[i];
        this.baseArray[i] = v;
        t.contents = this;
        t2.contents = new DiffArray(i, v2, t);
    }
}
class SemiPersistentImmediateArray {
    baseArray;
    init;
    constructor(baseArray, init) {
        this.baseArray = baseArray;
        this.init = init;
        const len = baseArray.length;
        for (let i = 0; i < len; ++i) {
            baseArray[i] = init(i);
        }
    }
    grow(newSize) {
        const arr = this.baseArray;
        const len = arr.length;
        newSize = Math.min(2 * len, newSize);
        arr.length = newSize;
        for (let i = len; i < newSize; ++i) {
            arr[i] = this.init(i);
        }
    }
    get(_cell, index) {
        const arr = this.baseArray;
        if (index >= arr.length) {
            this.grow(index + 1);
        }
        return arr[index];
    }
    getUnsafe(_cell, index) {
        return this.baseArray[index];
    }
    set(cell, index, value) {
        const arr = this.baseArray;
        const old = arr[index];
        arr[index] = value;
        const res = new ArrayCell(this);
        cell.contents = new DiffArray(index, old, res);
        return res;
    }
    reroot(_cell) { }
    rerootAux(i, v, t, t2) {
        this.baseArray[i] = v;
        t.contents = this;
        t2.contents = InvalidArray.IT;
    }
}
class DiffArray {
    index;
    value;
    baseArray;
    constructor(index, value, baseArray) {
        this.index = index;
        this.value = value;
        this.baseArray = baseArray;
    }
    get(t, index) {
        this.reroot(t);
        return t.get(index);
    }
    getUnsafe(t, index) {
        this.reroot(t);
        return t.getUnsafe(index);
    }
    set(_cell, _index, _value) {
        throw new Error('DiffArray.set: we should never get here.');
    }
    reroot(t) {
        const t2 = this.baseArray;
        t2.contents.reroot(t2);
        return t2.contents.rerootAux(this.index, this.value, t, t2);
    }
    rerootAux(_i, _v, _t, _t2) {
        throw new Error('DiffArray.rerootAux: we should never get here.');
    }
}
class InvalidArray {
    static IT = new InvalidArray();
    constructor() { }
    get(_t, _index) {
        throw new Error('Attempt to access Invalid semi-persistent array.');
    }
    getUnsafe(_t, _index) {
        throw new Error('Attempt to access Invalid semi-persistent array.');
    }
    set(_cell, _index, _value) {
        throw new Error('Attempt to mutate Invalid semi-persistent array.');
    }
    reroot(_t) {
        throw new Error('Attempt to reroot Invalid semi-persistent array.');
    }
    rerootAux(_i, _v, _t, _t2) {
        throw new Error('Attempt to rerootAux Invalid semi-persistent array.');
    }
}
export default class PersistentUnionFind {
    ranks;
    parents;
    static createPersistent(initialCapacity) {
        const ranks = new Array(initialCapacity);
        const reps = new Array(initialCapacity);
        return new PersistentUnionFind(new ArrayCell(new PersistentImmediateArray(ranks, () => 0)), new ArrayCell(new PersistentImmediateArray(reps, Variable.create)));
    }
    static createSemiPersistent(initialCapacity) {
        const ranks = new Array(initialCapacity);
        const reps = new Array(initialCapacity);
        return new PersistentUnionFind(new ArrayCell(new SemiPersistentImmediateArray(ranks, () => 0)), new ArrayCell(new SemiPersistentImmediateArray(reps, Variable.create)));
    }
    constructor(ranks, parents) {
        this.ranks = ranks;
        this.parents = parents;
    }
    find(id) {
        const t = this.findAux(id);
        this.parents = t[0];
        return t[1];
    }
    findAux(i) {
        const v2 = this.parents.get(i);
        const fi = v2.id;
        if (fi === i) {
            return [this.parents, v2];
        }
        else {
            const t = this.findAuxUnsafe(fi);
            t[0] = t[0].set(i, t[1]);
            return t;
        }
    }
    findAuxUnsafe(i) {
        const v2 = this.parents.getUnsafe(i);
        const fi = v2.id;
        if (fi === i) {
            return [this.parents, v2];
        }
        else {
            const t = this.findAuxUnsafe(fi);
            t[0] = t[0].set(i, t[1]);
            return t;
        }
    }
    bindValue(id, value) {
        const v = this.find(id);
        if (v.isBound)
            throw new Error('PersistentUnionFind.bindValue: binding to variable that is already bound.');
        return new PersistentUnionFind(this.ranks, this.parents.set(v.id, v.bind(value)));
    }
    bindVariable(x, y) {
        const vx = this.find(x);
        if (vx.isBound)
            throw new Error('PersistentUnionFind.bindVariable: binding to variable that is already bound.');
        const vy = this.find(y);
        return this.bindVariableUnsafe(vx, vy);
    }
    bindVariableUnsafe(vx, vy) {
        const cx = vx.id;
        const cy = vy.id;
        if (cx !== cy) {
            const rx = this.ranks.getUnsafe(cx);
            const ry = this.ranks.getUnsafe(cy);
            if (rx > ry) {
                return new PersistentUnionFind(this.ranks, this.parents.set(cy, vy.isBound ? vx.bind(vy.value) : vx));
            }
            else if (rx < ry) {
                return new PersistentUnionFind(this.ranks, this.parents.set(cx, vy));
            }
            else {
                return new PersistentUnionFind(this.ranks.set(cy, ry + 1), this.parents.set(cx, vy));
            }
        }
        else {
            return this;
        }
    }
}
//# sourceMappingURL=puf.js.map