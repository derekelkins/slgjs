import PUF from './puf';
export class Variable {
    id;
    constructor(id) {
        this.id = id;
    }
}
export class Substitution {
    uf;
    nextVariable;
    constructor(uf, nextVariable = 0) {
        this.uf = uf;
        this.nextVariable = nextVariable;
    }
    static emptyPersistent(initialCapacity = 10) { return new Substitution(PUF.createPersistent(initialCapacity)); }
    static emptySemiPersistent(initialCapacity = 10) { return new Substitution(PUF.createSemiPersistent(initialCapacity)); }
    freshVar() {
        const nv = this.nextVariable;
        return [new Variable(nv), new Substitution(this.uf, nv + 1)];
    }
    fresh(count) {
        if (count < 0)
            throw new Error('Substitution.fresh: attempt to create negative number of variables.');
        const nv = this.nextVariable;
        const newSize = nv + count;
        const vs = new Array(count);
        for (let i = 0; i < count; ++i) {
            vs[i] = new Variable(nv + i);
        }
        return [vs, new Substitution(this.uf, newSize)];
    }
    normalizedId(v) {
        return this.uf.find(v.id).id;
    }
    lookup(v) {
        const x = this.uf.find(v.id);
        return x.isBound ? x.value : x.id;
    }
    lookupVar(v) {
        return this.uf.find(v.id);
    }
    lookupAsVar(v) {
        const x = this.uf.find(v.id);
        return x.isBound ? x.value : new Variable(x.id);
    }
    lookupById(id) {
        const x = this.uf.find(id);
        return x.isBound ? x.value : new Variable(x.id);
    }
    bind(v, value) {
        return new Substitution(this.uf.bindValue(v.id, value), this.nextVariable);
    }
    unifyVar(x, y) {
        const vx = this.uf.find(x.id);
        const vy = this.uf.find(y.id);
        if (!vx.isBound) {
            return new Substitution(this.uf.bindVariableUnsafe(vx, vy), this.nextVariable);
        }
        else {
            if (!vy.isBound) {
                return new Substitution(this.uf.bindVariableUnsafe(vy, vx), this.nextVariable);
            }
            else {
                return vx.value === vy.value ? this : null;
            }
        }
    }
}
export const primitiveObjects = [ArrayBuffer];
function isPrimitiveObject(obj) {
    return primitiveObjects.some(proto => obj instanceof proto);
}
export function groundJsonNoSharing(x, sub) {
    if (x instanceof Variable)
        x = sub.lookupAsVar(x);
    switch (typeof x) {
        case 'object':
            if (x === null) {
                return x;
            }
            else if (x instanceof Variable) {
                return x;
            }
            else if (x instanceof Array) {
                const len = x.length;
                const result = new Array(len);
                for (let i = 0; i < len; ++i) {
                    result[i] = groundJsonNoSharing(x[i], sub);
                }
                return result;
            }
            else {
                if (isPrimitiveObject(x)) {
                    return x;
                }
                const result = {};
                for (const key in x) {
                    result[key] = groundJsonNoSharing(x[key], sub);
                }
                return result;
            }
        default:
            return x;
    }
}
export function groundJson(x, sub, mapping = {}) {
    let id = null;
    if (x instanceof Variable) {
        const v = sub.lookupVar(x);
        id = v.id;
        if (id in mapping)
            return mapping[id];
        x = v.isBound ? v.value : new Variable(id);
    }
    switch (typeof x) {
        case 'object':
            if (x === null) {
                return x;
            }
            else if (x instanceof Variable) {
                return x;
            }
            else if (x instanceof Array) {
                const len = x.length;
                const result = new Array(len);
                for (let i = 0; i < len; ++i) {
                    result[i] = groundJson(x[i], sub, mapping);
                }
                if (id !== null)
                    mapping[id] = result;
                return result;
            }
            else {
                if (isPrimitiveObject(x)) {
                    return x;
                }
                const result = {};
                for (const key in x) {
                    result[key] = groundJson(x[key], sub, mapping);
                }
                if (id !== null)
                    mapping[id] = result;
                return result;
            }
        default:
            return x;
    }
}
export function completelyGroundJson(x, sub, mapping = {}) {
    let id = null;
    if (x instanceof Variable) {
        const v = sub.lookupVar(x);
        id = v.id;
        if (id in mapping)
            return mapping[id];
        if (v.isBound) {
            x = v.value;
        }
        else {
            throw new Error('completelyGroundJson: term contains unbound variables');
        }
    }
    switch (typeof x) {
        case 'object':
            if (x === null) {
                return x;
            }
            else if (x instanceof Array) {
                const len = x.length;
                const result = new Array(len);
                for (let i = 0; i < len; ++i) {
                    result[i] = completelyGroundJson(x[i], sub, mapping);
                }
                if (id !== null)
                    mapping[id] = result;
                return result;
            }
            else {
                if (isPrimitiveObject(x)) {
                    return x;
                }
                const result = {};
                for (const key in x) {
                    result[key] = completelyGroundJson(x[key], sub, mapping);
                }
                if (id !== null)
                    mapping[id] = result;
                return result;
            }
        default:
            return x;
    }
}
export function refreshJson(x, sub, mapping = {}) {
    switch (typeof x) {
        case 'object':
            if (x === null) {
                return [x, sub];
            }
            else if (x instanceof Variable) {
                const xId = x.id;
                if (xId in mapping) {
                    return [mapping[xId], sub];
                }
                else {
                    const t = sub.freshVar();
                    mapping[xId] = t[0];
                    return t;
                }
            }
            else if (x instanceof Array) {
                let s = sub;
                const len = x.length;
                const newArray = new Array(len);
                for (let i = 0; i < len; ++i) {
                    const t = refreshJson(x[i], s, mapping);
                    newArray[i] = t[0];
                    s = t[1];
                }
                return [newArray, s];
            }
            else {
                if (isPrimitiveObject(x)) {
                    return [x, sub];
                }
                let s = sub;
                const newObject = {};
                for (const key in x) {
                    const t = refreshJson(x[key], s, mapping);
                    newObject[key] = t[0];
                    s = t[1];
                }
                return [newObject, s];
            }
        default:
            return [x, sub];
    }
}
export function looseMatchJson(x, y, sub) {
    if (x instanceof Variable)
        x = sub.lookupAsVar(x);
    if (x instanceof Variable) {
        return sub.bind(x, y);
    }
    else {
        switch (typeof x) {
            case 'object':
                if (x === null) {
                    return y === null ? sub : null;
                }
                else if (x instanceof Array) {
                    if (y instanceof Array) {
                        const len = x.length;
                        if (len !== y.length)
                            return null;
                        let s = sub;
                        for (let i = 0; i < len; ++i) {
                            s = looseMatchJson(x[i], y[i], s);
                            if (s === null)
                                return null;
                        }
                        return s;
                    }
                    else {
                        return null;
                    }
                }
                else {
                    if (y === null || typeof y !== 'object' || y instanceof Array)
                        return null;
                    let s = sub;
                    for (const key in x) {
                        if (!(key in y))
                            return null;
                        s = looseMatchJson(x[key], y[key], s);
                        if (s === null)
                            return null;
                    }
                    return s;
                }
            case 'undefined':
            case 'number':
            case 'string':
            case 'boolean':
                return x === y ? sub : null;
            default:
                return null;
        }
    }
}
export function looseUnifyJson(x, y, sub) {
    if (x instanceof Variable)
        x = sub.lookupAsVar(x);
    if (y instanceof Variable)
        y = sub.lookupAsVar(y);
    if (x instanceof Variable) {
        if (y instanceof Variable) {
            return sub.unifyVar(x, y);
        }
        else {
            return sub.bind(x, y);
        }
    }
    else if (y instanceof Variable) {
        return sub.bind(y, x);
    }
    else {
        switch (typeof x) {
            case 'object':
                if (x === null) {
                    return y === null ? sub : null;
                }
                else if (x instanceof Array) {
                    if (y instanceof Array) {
                        const len = x.length;
                        if (len !== y.length)
                            return null;
                        let s = sub;
                        for (let i = 0; i < len; ++i) {
                            s = looseUnifyJson(x[i], y[i], s);
                            if (s === null)
                                return null;
                        }
                        return s;
                    }
                    else {
                        return null;
                    }
                }
                else {
                    if (y === null || typeof y !== 'object' || y instanceof Array)
                        return null;
                    let s = sub;
                    for (const key in x) {
                        if (!(key in y))
                            return null;
                        s = looseUnifyJson(x[key], y[key], s);
                        if (s === null)
                            return null;
                    }
                    return s;
                }
            case 'undefined':
            case 'number':
            case 'string':
            case 'boolean':
                return x === y ? sub : null;
            default:
                return null;
        }
    }
}
export function matchJson(x, y, sub) {
    if (x instanceof Variable)
        x = sub.lookupAsVar(x);
    if (x instanceof Variable) {
        return sub.bind(x, y);
    }
    else {
        switch (typeof x) {
            case 'object':
                if (x === null) {
                    return y === null ? sub : null;
                }
                else if (x instanceof Array) {
                    if (y instanceof Array) {
                        const len = x.length;
                        if (len !== y.length)
                            return null;
                        let s = sub;
                        for (let i = 0; i < len; ++i) {
                            s = matchJson(x[i], y[i], s);
                            if (s === null)
                                return null;
                        }
                        return s;
                    }
                    else {
                        return null;
                    }
                }
                else {
                    if (y === null || typeof y !== 'object' || y instanceof Array)
                        return null;
                    const xKeys = Object.keys(x).sort();
                    const yKeys = Object.keys(y).sort();
                    const len = xKeys.length;
                    if (len !== yKeys.length)
                        return null;
                    let s = sub;
                    for (let i = 0; i < len; ++i) {
                        const key = xKeys[i];
                        if (key !== yKeys[i])
                            return null;
                        s = matchJson(x[key], y[key], s);
                        if (s === null)
                            return null;
                    }
                    return s;
                }
            case 'undefined':
            case 'number':
            case 'string':
            case 'boolean':
                return x === y ? sub : null;
            default:
                return null;
        }
    }
}
export function unifyJson(x, y, sub) {
    if (x instanceof Variable)
        x = sub.lookupAsVar(x);
    if (y instanceof Variable)
        y = sub.lookupAsVar(y);
    if (x instanceof Variable) {
        if (y instanceof Variable) {
            return sub.unifyVar(x, y);
        }
        else {
            return sub.bind(x, y);
        }
    }
    else if (y instanceof Variable) {
        return sub.bind(y, x);
    }
    else {
        switch (typeof x) {
            case 'object':
                if (x === null) {
                    return y === null ? sub : null;
                }
                else if (x instanceof Array) {
                    if (y instanceof Array) {
                        const len = x.length;
                        if (len !== y.length)
                            return null;
                        let s = sub;
                        for (let i = 0; i < len; ++i) {
                            s = unifyJson(x[i], y[i], s);
                            if (s === null)
                                return null;
                        }
                        return s;
                    }
                    else {
                        return null;
                    }
                }
                else {
                    if (y === null || typeof y !== 'object' || y instanceof Array)
                        return null;
                    const xKeys = Object.keys(x).sort();
                    const yKeys = Object.keys(y).sort();
                    const len = xKeys.length;
                    if (len !== yKeys.length)
                        return null;
                    let s = sub;
                    for (let i = 0; i < len; ++i) {
                        const key = xKeys[i];
                        if (key !== yKeys[i])
                            return null;
                        s = unifyJson(x[key], y[key], s);
                        if (s === null)
                            return null;
                    }
                    return s;
                }
            case 'undefined':
            case 'number':
            case 'string':
            case 'boolean':
                return x === y ? sub : null;
            default:
                return null;
        }
    }
}
//# sourceMappingURL=unify.js.map