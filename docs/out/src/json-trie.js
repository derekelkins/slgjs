import { Variable } from './unify';
function emptyObjectUnless(x) { return x === void (0) ? {} : x; }
function isEmptyObject(x) {
    for (const _ in x) {
        return false;
    }
    return true;
}
function convert(type, val) {
    if (type === 'boolean')
        return Boolean(val);
    if (type === 'number')
        return Number(val);
    return val;
}
export class JsonTrie {
    trie;
    constructor(trie = {}) {
        this.trie = trie;
    }
    static fromJson(json) {
        return new JsonTrie(json);
    }
    static create() {
        return new JsonTrie();
    }
    get json() {
        return this.trie;
    }
    insert(key, val) {
        return JsonTrie.insertRec(key, val, this.trie);
    }
    modify(key, f) {
        return JsonTrie.modifyRec(key, f, this.trie);
    }
    clear() {
        this.trie = {};
    }
    minus(other) {
        JsonTrie.minusRec(this.trie, other.trie);
        return this;
    }
    contains(key) {
        return JsonTrie.containsRec(key, this.trie);
    }
    lookup(key) {
        return JsonTrie.lookupRec(key, this.trie);
    }
    *keys() {
        for (const t of JsonTrie.rowRec(this.trie)) {
            yield t[0];
        }
    }
    *values() {
        for (const t of JsonTrie.rowRec(this.trie)) {
            yield t[1];
        }
    }
    entries() {
        return JsonTrie.rowRec(this.trie);
    }
    entriesCont(k) {
        return JsonTrie.rowContRec(this.trie, k);
    }
    *match(key, sub) {
        for (const t of JsonTrie.matchRec(key, sub, this.trie)) {
            yield t[1];
        }
    }
    matchWithValue(key, sub) {
        return JsonTrie.matchRec(key, sub, this.trie);
    }
    matchCont(key, sub, k) {
        return JsonTrie.matchContRec(key, sub, this.trie, k);
    }
    static *matchRecArray(key, i, sub, curr) {
        if (i < key.length) {
            for (const t of JsonTrie.matchRec(key[i], sub, curr)) {
                yield* JsonTrie.matchRecArray(key, i + 1, t[1], t[0]);
            }
        }
        else {
            if ('empty' in curr)
                yield [curr.empty, sub];
        }
    }
    static *matchRecObject(key, keys, i, sub, curr) {
        if (i < keys.length) {
            let node = curr.more;
            if (node === void (0))
                return;
            const k = keys[i];
            node = node[k];
            if (node === void (0))
                return;
            for (const t of JsonTrie.matchRec(key[k], sub, node)) {
                yield* JsonTrie.matchRecObject(key, keys, i + 1, t[1], t[0]);
            }
        }
        else {
            if ('empty' in curr)
                yield [curr.empty, sub];
        }
    }
    static *matchRec(key, sub, curr) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                if ('null' in curr)
                    yield [curr.null, sub];
            }
            else if (key instanceof Variable) {
                const v = sub.lookupAsVar(key);
                if (v instanceof Variable) {
                    for (const t of JsonTrie.rowRec(curr)) {
                        yield [t[1], sub.bind(v, t[0])];
                    }
                }
                else {
                    yield* JsonTrie.matchRec(v, sub, curr);
                }
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node !== void (0)) {
                    yield* JsonTrie.matchRecArray(key, 0, sub, node);
                }
            }
            else {
                let node = curr.object;
                if (node !== void (0)) {
                    const keys = Object.keys(key).sort();
                    yield* JsonTrie.matchRecObject(key, keys, 0, sub, node);
                }
            }
        }
        else if (type === 'undefined') {
            if ('undefined' in curr)
                yield [curr.undefined, sub];
        }
        else {
            const node = curr[type];
            if (node !== void (0)) {
                if (key in node)
                    yield [node[key], sub];
            }
        }
    }
    static matchContRecArray(key, i, sub, curr, k) {
        if (i < key.length) {
            return JsonTrie.matchContRec(key[i], sub, curr, (s, v) => {
                return JsonTrie.matchContRecArray(key, i + 1, s, v, k);
            });
        }
        else {
            if ('empty' in curr)
                return k(sub, curr.empty);
        }
    }
    static matchContRecObject(key, keys, i, sub, curr, k) {
        if (i < keys.length) {
            let node = curr.more;
            if (node === void (0))
                return;
            const ki = keys[i];
            node = node[ki];
            if (node === void (0))
                return;
            return JsonTrie.matchContRec(key[ki], sub, node, (s, v) => {
                return JsonTrie.matchContRecObject(key, keys, i + 1, s, v, k);
            });
        }
        else {
            if ('empty' in curr)
                return k(sub, curr.empty);
        }
    }
    static matchContRec(key, sub, curr, k) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                if ('null' in curr)
                    return k(sub, curr.null);
            }
            else if (key instanceof Variable) {
                const v = sub.lookupAsVar(key);
                if (v instanceof Variable) {
                    return JsonTrie.rowContRec(curr, (x, val) => k(sub.bind(v, x), val));
                }
                else {
                    return JsonTrie.matchContRec(v, sub, curr, k);
                }
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node !== void (0)) {
                    return JsonTrie.matchContRecArray(key, 0, sub, node, k);
                }
            }
            else {
                let node = curr.object;
                if (node !== void (0)) {
                    const keys = Object.keys(key).sort();
                    return JsonTrie.matchContRecObject(key, keys, 0, sub, node, k);
                }
            }
        }
        else if (type === 'undefined') {
            if ('undefined' in curr)
                return k(sub, curr.undefined);
        }
        else {
            const node = curr[type];
            if (node !== void (0)) {
                if (key in node)
                    return k(sub, node[key]);
            }
        }
    }
    static *rowRecObject(curr, result) {
        if ('empty' in curr) {
            const obj = {};
            for (const t of result) {
                obj[t[0]] = t[1];
            }
            yield [obj, curr.empty];
        }
        const moreNode = curr.more;
        if (moreNode === void (0))
            return;
        for (const k in moreNode) {
            const node = moreNode[k];
            for (const type in node) {
                switch (type) {
                    case 'array':
                        for (const t of JsonTrie.rowRecArray(node.array, [])) {
                            result.push([k, t[0]]);
                            yield* JsonTrie.rowRecObject(t[1], result);
                            result.pop();
                        }
                        break;
                    case 'object':
                        for (const t of JsonTrie.rowRecObject(node.object, [])) {
                            result.push([k, t[0]]);
                            yield* JsonTrie.rowRecObject(t[1], result);
                            result.pop();
                        }
                        break;
                    case 'null':
                        result.push([k, null]);
                        yield* JsonTrie.rowRecObject(node.null, result);
                        result.pop();
                        break;
                    case 'undefined':
                        result.push([k, void (0)]);
                        yield* JsonTrie.rowRecObject(node.undefined, result);
                        result.pop();
                        break;
                    case 'number':
                    case 'boolean':
                    case 'string':
                        const valNode = node[type];
                        for (const k2 in valNode) {
                            result.push([k, convert(type, k2)]);
                            yield* JsonTrie.rowRecObject(valNode[k2], result);
                            result.pop();
                        }
                        break;
                }
            }
        }
    }
    static *rowRecArray(curr, result) {
        for (const type in curr) {
            switch (type) {
                case 'empty':
                    yield [result.slice(), curr.empty];
                    break;
                case 'array':
                    for (const t of JsonTrie.rowRecArray(curr.array, [])) {
                        result.push(t[0]);
                        yield* JsonTrie.rowRecArray(t[1], result);
                        result.pop();
                    }
                    break;
                case 'object':
                    for (const t of JsonTrie.rowRecObject(curr.object, [])) {
                        result.push(t[0]);
                        yield* JsonTrie.rowRecArray(t[1], result);
                        result.pop();
                    }
                    break;
                case 'null':
                    result.push(null);
                    yield* JsonTrie.rowRecArray(curr.null, result);
                    result.pop();
                    break;
                case 'undefined':
                    result.push(void (0));
                    yield* JsonTrie.rowRecArray(curr.undefined, result);
                    result.pop();
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        result.push(convert(type, k));
                        yield* JsonTrie.rowRecArray(valNode[k], result);
                        result.pop();
                    }
                    break;
            }
        }
    }
    static *rowRec(curr) {
        for (const type in curr) {
            switch (type) {
                case 'array':
                    yield* JsonTrie.rowRecArray(curr.array, []);
                    break;
                case 'object':
                    yield* JsonTrie.rowRecObject(curr.object, []);
                    break;
                case 'null':
                    yield [null, curr.null];
                    break;
                case 'undefined':
                    yield [void (0), curr.undefined];
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        yield [convert(type, k), valNode[k]];
                    }
                    break;
            }
        }
    }
    static rowContRecObject(curr, result, cont) {
        if ('empty' in curr) {
            const obj = {};
            for (const t of result) {
                obj[t[0]] = t[1];
            }
            cont(obj, curr.empty);
        }
        const moreNode = curr.more;
        if (moreNode === void (0))
            return;
        for (const k in moreNode) {
            const node = moreNode[k];
            for (const type in node) {
                switch (type) {
                    case 'array':
                        JsonTrie.rowContRecArray(node.array, [], (key, v) => {
                            result.push([k, key]);
                            JsonTrie.rowContRecObject(v, result, cont);
                            result.pop();
                        });
                        break;
                    case 'object':
                        JsonTrie.rowContRecObject(node.object, [], (key, v) => {
                            result.push([k, key]);
                            JsonTrie.rowContRecObject(v, result, cont);
                            result.pop();
                        });
                        break;
                    case 'null':
                        result.push([k, null]);
                        JsonTrie.rowContRecObject(node.null, result, cont);
                        result.pop();
                        break;
                    case 'undefined':
                        result.push([k, void (0)]);
                        JsonTrie.rowContRecObject(node.undefined, result, cont);
                        result.pop();
                        break;
                    case 'number':
                    case 'boolean':
                    case 'string':
                        const valNode = node[type];
                        for (const k2 in valNode) {
                            result.push([k, convert(type, k2)]);
                            JsonTrie.rowContRecObject(valNode[k2], result, cont);
                            result.pop();
                        }
                        break;
                }
            }
        }
    }
    static rowContRecArray(curr, result, cont) {
        for (const type in curr) {
            switch (type) {
                case 'empty':
                    cont(result.slice(), curr.empty);
                    break;
                case 'array':
                    JsonTrie.rowContRecArray(curr.array, [], (k, v) => {
                        result.push(k);
                        JsonTrie.rowContRecArray(v, result, cont);
                        result.pop();
                    });
                    break;
                case 'object':
                    JsonTrie.rowContRecObject(curr.object, [], (k, v) => {
                        result.push(k);
                        JsonTrie.rowContRecArray(v, result, cont);
                        result.pop();
                    });
                    break;
                case 'null':
                    result.push(null);
                    JsonTrie.rowContRecArray(curr.null, result, cont);
                    result.pop();
                    break;
                case 'undefined':
                    result.push(void (0));
                    JsonTrie.rowContRecArray(curr.undefined, result, cont);
                    result.pop();
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        result.push(convert(type, k));
                        JsonTrie.rowContRecArray(valNode[k], result, cont);
                        result.pop();
                    }
                    break;
            }
        }
    }
    static rowContRec(curr, cont) {
        for (const type in curr) {
            switch (type) {
                case 'array':
                    JsonTrie.rowContRecArray(curr.array, [], cont);
                    break;
                case 'object':
                    JsonTrie.rowContRecObject(curr.object, [], cont);
                    break;
                case 'null':
                    cont(null, curr.null);
                    break;
                case 'undefined':
                    cont(void (0), curr.undefined);
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        cont(convert(type, k), valNode[k]);
                    }
                    break;
            }
        }
    }
    static lookupRec(key, curr) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return curr.null;
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    return void (0);
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrie.lookupRec(key[i], node);
                    if (node === void (0))
                        return void (0);
                }
                node = node.empty;
                return node;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    return void (0);
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    node = node.more;
                    if (node === void (0))
                        return void (0);
                    node = node[k];
                    if (node === void (0))
                        return void (0);
                    node = JsonTrie.lookupRec(key[k], node);
                    if (node === void (0))
                        return void (0);
                }
                node = node.empty;
                return node;
            }
        }
        else if (type === 'undefined') {
            return curr.undefined;
        }
        else {
            const node = curr[type];
            if (node === void (0))
                return void (0);
            return node[key];
        }
    }
    static containsRec(key, curr) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return 'null' in curr;
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    return false;
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrie.lookupRec(key[i], node);
                    if (node === void (0))
                        return false;
                }
                return 'empty' in node;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    return false;
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    node = node.more;
                    if (node === void (0))
                        return false;
                    node = node[k];
                    if (node === void (0))
                        return false;
                    node = JsonTrie.lookupRec(key[k], node);
                    if (node === void (0))
                        return false;
                }
                return 'empty' in node;
            }
        }
        else if (type === 'undefined') {
            return 'undefined' in curr;
        }
        else {
            const node = curr[type];
            if (node === void (0))
                false;
            return key in node;
        }
    }
    static insertRec(key, val, curr, root = true) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                if (root)
                    return curr.null = val;
                let node = curr.null;
                if (node === void (0))
                    curr.null = node = val;
                return node;
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    curr.array = node = {};
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrie.insertRec(key[i], {}, node, false);
                }
                if (root)
                    return node.empty = val;
                let node2 = node.empty;
                if (node2 === void (0))
                    node.empty = node2 = val;
                return node2;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    curr.object = node = {};
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    let node2 = node.more;
                    if (node2 === void (0))
                        node.more = node2 = {};
                    let node3 = node2[k];
                    if (node3 === void (0))
                        node2[k] = node3 = {};
                    node = JsonTrie.insertRec(key[k], {}, node3, false);
                }
                if (root)
                    return node.empty = val;
                let node2 = node.empty;
                if (node2 === void (0))
                    node.empty = node2 = val;
                return node2;
            }
        }
        else if (type === 'undefined') {
            if (root)
                return curr.undefined = val;
            let node = curr.undefined;
            if (node === void (0))
                curr.undefined = node = val;
            return node;
        }
        else {
            let node = curr[type];
            if (node === void (0))
                curr[type] = node = {};
            if (root)
                return node[key] = val;
            let node2 = node[key];
            if (node2 === void (0))
                node[key] = node2 = val;
            return node2;
        }
    }
    static modifyRec(key, f, curr) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return curr.null = f(curr.null);
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    curr.array = node = {};
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrie.modifyRec(key[i], emptyObjectUnless, node);
                }
                return node.empty = f(node.empty);
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    curr.object = node = {};
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    let node2 = node.more;
                    if (node2 === void (0))
                        node.more = node2 = {};
                    let node3 = node2[k];
                    if (node3 === void (0))
                        node2[k] = node3 = {};
                    node = JsonTrie.modifyRec(key[k], emptyObjectUnless, node3);
                }
                return node.empty = f(node.empty);
            }
        }
        else if (type === 'undefined') {
            return curr.undefined = f(curr.undefined);
        }
        else {
            let node = curr[type];
            if (node === void (0))
                curr[type] = node = {};
            return node[key] = f(node[key]);
        }
    }
    static minusRecObject(curr, other, cont) {
        if ('empty' in other && 'empty' in curr) {
            if (cont(curr.empty, other.empty)) {
                delete curr.empty;
            }
        }
        if (!('more' in other))
            return;
        const otherMore = other.more;
        if (!('more' in curr))
            return;
        const currMore = curr.more;
        for (const k in otherMore) {
            if (!(k in currMore))
                continue;
            const otherNode = otherMore[k];
            const node = currMore[k];
            for (const type in otherNode) {
                switch (type) {
                    case 'array':
                        JsonTrie.minusRecArray(node.array, otherNode.array, (c, o) => (JsonTrie.minusRecObject(c, o, cont), isEmptyObject(c)));
                        if (isEmptyObject(node.array))
                            delete node.array;
                        break;
                    case 'object':
                        JsonTrie.minusRecObject(node.object, otherNode.object, (c, o) => (JsonTrie.minusRecObject(c, o, cont), isEmptyObject(c)));
                        if (isEmptyObject(node.object))
                            delete node.object;
                        break;
                    case 'null':
                    case 'undefined':
                        const currt = node[type];
                        const othert = otherNode[type];
                        JsonTrie.minusRecObject(currt, othert, cont);
                        if (isEmptyObject(currt))
                            delete node[type];
                        break;
                    case 'number':
                    case 'boolean':
                    case 'string':
                        const nodet = node[type];
                        const otherNodet = otherNode[type];
                        for (const k in otherNodet) {
                            if (k in nodet) {
                                const currk = nodet[k];
                                const otherk = otherNodet[k];
                                JsonTrie.minusRecObject(currk, otherk, cont);
                                if (isEmptyObject(currk))
                                    delete nodet[k];
                            }
                        }
                        if (isEmptyObject(nodet))
                            delete node[type];
                        break;
                }
            }
            if (isEmptyObject(node))
                delete currMore[k];
        }
        if (isEmptyObject(currMore))
            delete curr.more;
    }
    static minusRecArray(curr, other, cont) {
        for (const type in other) {
            if (!(type in curr))
                continue;
            switch (type) {
                case 'empty':
                    if (cont(curr.empty, other.empty)) {
                        delete curr.empty;
                    }
                    break;
                case 'array':
                    JsonTrie.minusRecArray(curr.array, other.array, (c, o) => (JsonTrie.minusRecArray(c, o, cont), isEmptyObject(c)));
                    if (isEmptyObject(curr.array))
                        delete curr.array;
                    break;
                case 'object':
                    JsonTrie.minusRecObject(curr.object, other.object, (c, o) => (JsonTrie.minusRecArray(c, o, cont), isEmptyObject(c)));
                    if (isEmptyObject(curr.object))
                        delete curr.object;
                    break;
                case 'null':
                case 'undefined':
                    const currt = curr[type];
                    const othert = other[type];
                    JsonTrie.minusRecArray(currt, othert, cont);
                    if (isEmptyObject(currt))
                        delete curr[type];
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const node = curr[type];
                    const otherNode = other[type];
                    for (const k in otherNode) {
                        if (k in node) {
                            const currk = node[k];
                            const otherk = otherNode[k];
                            JsonTrie.minusRecArray(currk, otherk, cont);
                            if (isEmptyObject(currk))
                                delete node[k];
                        }
                    }
                    if (isEmptyObject(node))
                        delete curr[type];
                    break;
            }
        }
    }
    static minusRec(curr, other) {
        for (const type in other) {
            if (!(type in curr))
                continue;
            switch (type) {
                case 'array':
                    JsonTrie.minusRecArray(curr.array, other.array, () => true);
                    if (isEmptyObject(curr.array))
                        delete curr.array;
                    break;
                case 'object':
                    JsonTrie.minusRecObject(curr.object, other.object, () => true);
                    if (isEmptyObject(curr.object))
                        delete curr.object;
                    break;
                case 'null':
                case 'undefined':
                    delete curr[type];
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                    const node = curr[type];
                    const otherNode = other[type];
                    for (const k in otherNode) {
                        delete node[k];
                    }
                    if (isEmptyObject(node))
                        delete curr[type];
                    break;
            }
        }
    }
}
export class JsonTrieTerm {
    trie;
    constructor(trie = {}) {
        this.trie = trie;
    }
    static fromJson(json) {
        return new JsonTrieTerm(json);
    }
    static create() {
        return new JsonTrieTerm();
    }
    static convert(type, val) {
        if (type === 'boolean')
            return Boolean(val);
        if (type === 'number')
            return Number(val);
        if (type === 'variable')
            return new Variable(Number(val));
        return val;
    }
    get json() {
        return this.trie;
    }
    insert(key, val) {
        return JsonTrieTerm.insertRec(key, val, this.trie, { count: 0 });
    }
    modify(key, f) {
        return JsonTrieTerm.modifyRec(key, f, this.trie, { count: 0 });
    }
    modifyWithVars(key, f) {
        return JsonTrieTerm.modifyWithVarsRec(key, f, this.trie, { vars: [] });
    }
    clear() {
        this.trie = {};
    }
    minus(other) {
        JsonTrieTerm.minusRec(this.trie, other.trie);
        return this;
    }
    contains(key) {
        return JsonTrieTerm.containsRec(key, this.trie, { count: 0 });
    }
    lookup(key) {
        return JsonTrieTerm.lookupRec(key, this.trie, { count: 0 });
    }
    *keys() {
        for (const t of JsonTrieTerm.rowRec(this.trie)) {
            yield t[0];
        }
    }
    *values() {
        for (const t of JsonTrieTerm.rowRec(this.trie)) {
            yield t[1];
        }
    }
    entries() {
        return JsonTrieTerm.rowRec(this.trie);
    }
    entriesCont(k) {
        return JsonTrieTerm.rowContRec(this.trie, k);
    }
    static *rowRecObject(curr, result) {
        if ('empty' in curr) {
            const obj = {};
            for (const t of result) {
                obj[t[0]] = t[1];
            }
            yield [obj, curr.empty];
        }
        const moreNode = curr.more;
        if (moreNode === void (0))
            return;
        for (const k in moreNode) {
            const node = moreNode[k];
            for (const type in node) {
                switch (type) {
                    case 'array':
                        for (const t of JsonTrieTerm.rowRecArray(node.array, [])) {
                            result.push([k, t[0]]);
                            yield* JsonTrieTerm.rowRecObject(t[1], result);
                            result.pop();
                        }
                        break;
                    case 'object':
                        for (const t of JsonTrieTerm.rowRecObject(node.object, [])) {
                            result.push([k, t[0]]);
                            yield* JsonTrieTerm.rowRecObject(t[1], result);
                            result.pop();
                        }
                        break;
                    case 'null':
                        result.push([k, null]);
                        yield* JsonTrieTerm.rowRecObject(node.null, result);
                        result.pop();
                        break;
                    case 'undefined':
                        result.push([k, void (0)]);
                        yield* JsonTrieTerm.rowRecObject(node.undefined, result);
                        result.pop();
                        break;
                    case 'number':
                    case 'string':
                    case 'boolean':
                    case 'variable':
                        const valNode = node[type];
                        for (const k2 in valNode) {
                            result.push([k, JsonTrieTerm.convert(type, k2)]);
                            yield* JsonTrieTerm.rowRecObject(valNode[k2], result);
                            result.pop();
                        }
                        break;
                }
            }
        }
    }
    static *rowRecArray(curr, result) {
        for (const type in curr) {
            switch (type) {
                case 'empty':
                    yield [result.slice(), curr.empty];
                    break;
                case 'array':
                    for (const t of JsonTrieTerm.rowRecArray(curr.array, [])) {
                        result.push(t[0]);
                        yield* JsonTrieTerm.rowRecArray(t[1], result);
                        result.pop();
                    }
                    break;
                case 'object':
                    for (const t of JsonTrieTerm.rowRecObject(curr.object, [])) {
                        result.push(t[0]);
                        yield* JsonTrieTerm.rowRecArray(t[1], result);
                        result.pop();
                    }
                    break;
                case 'null':
                    result.push(null);
                    yield* JsonTrieTerm.rowRecArray(curr.null, result);
                    result.pop();
                    break;
                case 'undefined':
                    result.push(void (0));
                    yield* JsonTrieTerm.rowRecArray(curr.undefined, result);
                    result.pop();
                    break;
                case 'number':
                case 'string':
                case 'boolean':
                case 'variable':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        result.push(JsonTrieTerm.convert(type, k));
                        yield* JsonTrieTerm.rowRecArray(valNode[k], result);
                        result.pop();
                    }
                    break;
            }
        }
    }
    static *rowRec(curr) {
        for (const type in curr) {
            switch (type) {
                case 'array':
                    yield* JsonTrieTerm.rowRecArray(curr.array, []);
                    break;
                case 'object':
                    yield* JsonTrieTerm.rowRecObject(curr.object, []);
                    break;
                case 'null':
                    yield [null, curr.null];
                    break;
                case 'undefined':
                    yield [void (0), curr.undefined];
                    break;
                case 'number':
                case 'string':
                case 'boolean':
                case 'variable':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        yield [JsonTrieTerm.convert(type, k), valNode[k]];
                    }
                    break;
            }
        }
    }
    static rowContRecObject(curr, result, cont) {
        if ('empty' in curr) {
            const obj = {};
            for (const t of result) {
                obj[t[0]] = t[1];
            }
            cont(obj, curr.empty);
        }
        const moreNode = curr.more;
        if (moreNode === void (0))
            return;
        for (const k in moreNode) {
            const node = moreNode[k];
            for (const type in node) {
                switch (type) {
                    case 'array':
                        JsonTrieTerm.rowContRecArray(node.array, [], (key, val) => {
                            result.push([k, key]);
                            JsonTrieTerm.rowContRecObject(val, result, cont);
                            result.pop();
                        });
                        break;
                    case 'object':
                        JsonTrieTerm.rowContRecObject(node.object, [], (key, val) => {
                            result.push([k, key]);
                            JsonTrieTerm.rowContRecObject(val, result, cont);
                            result.pop();
                        });
                        break;
                    case 'null':
                        result.push([k, null]);
                        JsonTrieTerm.rowContRecObject(node.null, result, cont);
                        result.pop();
                        break;
                    case 'undefined':
                        result.push([k, void (0)]);
                        JsonTrieTerm.rowContRecObject(node.undefined, result, cont);
                        result.pop();
                        break;
                    case 'number':
                    case 'string':
                    case 'boolean':
                    case 'variable':
                        const valNode = node[type];
                        for (const k2 in valNode) {
                            result.push([k, JsonTrieTerm.convert(type, k2)]);
                            JsonTrieTerm.rowContRecObject(valNode[k2], result, cont);
                            result.pop();
                        }
                        break;
                }
            }
        }
    }
    static rowContRecArray(curr, result, cont) {
        for (const type in curr) {
            switch (type) {
                case 'empty':
                    cont(result.slice(), curr.empty);
                    break;
                case 'array':
                    JsonTrieTerm.rowContRecArray(curr.array, [], (key, val) => {
                        result.push(key);
                        JsonTrieTerm.rowContRecArray(val, result, cont);
                        result.pop();
                    });
                    break;
                case 'object':
                    JsonTrieTerm.rowContRecObject(curr.object, [], (key, val) => {
                        result.push(key);
                        JsonTrieTerm.rowContRecArray(val, result, cont);
                        result.pop();
                    });
                    break;
                case 'null':
                    result.push(null);
                    JsonTrieTerm.rowContRecArray(curr.null, result, cont);
                    result.pop();
                    break;
                case 'undefined':
                    result.push(void (0));
                    JsonTrieTerm.rowContRecArray(curr.undefined, result, cont);
                    result.pop();
                    break;
                case 'number':
                case 'string':
                case 'boolean':
                case 'variable':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        result.push(JsonTrieTerm.convert(type, k));
                        JsonTrieTerm.rowContRecArray(valNode[k], result, cont);
                        result.pop();
                    }
                    break;
            }
        }
    }
    static rowContRec(curr, cont) {
        for (const type in curr) {
            switch (type) {
                case 'array':
                    JsonTrieTerm.rowContRecArray(curr.array, [], cont);
                    break;
                case 'object':
                    JsonTrieTerm.rowContRecObject(curr.object, [], cont);
                    break;
                case 'null':
                    cont(null, curr.null);
                    break;
                case 'undefined':
                    cont(void (0), curr.undefined);
                    break;
                case 'number':
                case 'string':
                case 'boolean':
                case 'variable':
                    const valNode = curr[type];
                    for (const k in valNode) {
                        cont(JsonTrieTerm.convert(type, k), valNode[k]);
                    }
                    break;
            }
        }
    }
    static lookupRec(key, curr, varMap) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return curr.null;
            }
            else if (key instanceof Variable) {
                let node = curr.variable;
                if (node === void (0))
                    return void (0);
                let vId = varMap[key.id];
                if (vId === void (0)) {
                    varMap[key.id] = vId = varMap.count++;
                }
                return node[vId];
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    return void (0);
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrieTerm.lookupRec(key[i], node, varMap);
                    if (node === void (0))
                        return void (0);
                }
                node = node.empty;
                return node;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    return void (0);
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    node = node.more;
                    if (node === void (0))
                        return void (0);
                    node = node[k];
                    if (node === void (0))
                        return void (0);
                    node = JsonTrieTerm.lookupRec(key[k], node, varMap);
                    if (node === void (0))
                        return void (0);
                }
                node = node.empty;
                return node;
            }
        }
        else if (type === 'undefined') {
            return curr.undefined;
        }
        else {
            const node = curr[type];
            if (node === void (0))
                return void (0);
            return node[key];
        }
    }
    static containsRec(key, curr, varMap) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return 'null' in curr;
            }
            else if (key instanceof Variable) {
                let node = curr.variable;
                if (node === void (0))
                    return false;
                let vId = varMap[key.id];
                if (vId === void (0)) {
                    varMap[key.id] = vId = varMap.count++;
                    return true;
                }
                return vId in node;
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    return false;
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrieTerm.lookupRec(key[i], node, varMap);
                    if (node === void (0))
                        return false;
                }
                return 'empty' in node;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    return false;
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    node = node.more;
                    if (node === void (0))
                        return false;
                    node = node[k];
                    if (node === void (0))
                        return false;
                    node = JsonTrieTerm.lookupRec(key[k], node, varMap);
                    if (node === void (0))
                        return false;
                }
                return 'empty' in node;
            }
        }
        else if (type === 'undefined') {
            return 'undefined' in curr;
        }
        else {
            const node = curr[type];
            if (node === void (0))
                return false;
            return key in node;
        }
    }
    static insertRec(key, val, curr, varMap, root = true) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                if (root)
                    return curr.null = val;
                let node = curr.null;
                if (node === void (0))
                    curr.null = node = val;
                return node;
            }
            else if (key instanceof Variable) {
                let vId = varMap[key.id];
                if (vId === void (0))
                    varMap[key.id] = vId = varMap.count++;
                let node = curr.variable;
                if (node === void (0))
                    curr.variable = node = {};
                if (root)
                    return node[vId] = val;
                let node2 = node[vId];
                if (node2 === void (0))
                    node[vId] = node2 = val;
                return node2;
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    curr.array = node = {};
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrieTerm.insertRec(key[i], {}, node, varMap, false);
                }
                if (root)
                    return node.empty = val;
                let node2 = node.empty;
                if (node2 === void (0))
                    node.empty = node2 = val;
                return node2;
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    curr.object = node = {};
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    let node2 = node.more;
                    if (node2 === void (0))
                        node.more = node2 = {};
                    let node3 = node2[k];
                    if (node3 === void (0))
                        node2[k] = node3 = {};
                    node = JsonTrieTerm.insertRec(key[k], {}, node3, varMap, false);
                }
                if (root)
                    return node.empty = val;
                let node2 = node.empty;
                if (node2 === void (0))
                    node.empty = node2 = val;
                return node2;
            }
        }
        else if (type === 'undefined') {
            if (root)
                return curr.undefined = val;
            let node = curr.undefined;
            if (node === void (0))
                curr.undefined = node = val;
            return node;
        }
        else {
            let node = curr[type];
            if (node === void (0))
                curr[type] = node = {};
            if (root)
                return node[key] = val;
            let node2 = node[key];
            if (node2 === void (0))
                node[key] = node2 = val;
            return node2;
        }
    }
    static modifyRec(key, f, curr, varMap) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return curr.null = f(curr.null, 'null' in curr);
            }
            else if (key instanceof Variable) {
                let vId = varMap[key.id];
                if (vId === void (0))
                    varMap[key.id] = vId = varMap.count++;
                let node = curr.variable;
                if (node === void (0))
                    curr.variable = node = {};
                return node[vId] = f(node[vId], vId in node);
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    curr.array = node = {};
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrieTerm.modifyRec(key[i], emptyObjectUnless, node, varMap);
                }
                return node.empty = f(node.empty, 'empty' in node);
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    curr.object = node = {};
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    let node2 = node.more;
                    if (node2 === void (0))
                        node.more = node2 = {};
                    let node3 = node2[k];
                    if (node3 === void (0))
                        node2[k] = node3 = {};
                    node = JsonTrieTerm.modifyRec(key[k], emptyObjectUnless, node3, varMap);
                }
                return node.empty = f(node.empty, 'empty' in node);
            }
        }
        else if (type === 'undefined') {
            return curr.undefined = f(curr.undefined, 'undefined' in curr);
        }
        else {
            let node = curr[type];
            if (node === void (0))
                curr[type] = node = {};
            return node[key] = f(node[key], key in node);
        }
    }
    static modifyWithVarsRec(key, f, curr, varMap) {
        const type = typeof key;
        if (type === 'object') {
            if (key === null) {
                return curr.null = f(curr.null, varMap);
            }
            else if (key instanceof Variable) {
                let vId = varMap[key.id];
                if (vId === void (0)) {
                    varMap[key.id] = vId = varMap.vars.length;
                    varMap.vars.push(key);
                }
                let node = curr.variable;
                if (node === void (0))
                    curr.variable = node = {};
                return node[vId] = f(node[vId], varMap);
            }
            else if (key instanceof Array) {
                let node = curr.array;
                if (node === void (0))
                    curr.array = node = {};
                const len = key.length;
                for (let i = 0; i < len; ++i) {
                    node = JsonTrieTerm.modifyWithVarsRec(key[i], emptyObjectUnless, node, varMap);
                }
                return node.empty = f(node.empty, varMap);
            }
            else {
                let node = curr.object;
                if (node === void (0))
                    curr.object = node = {};
                const keys = Object.keys(key).sort();
                const len = keys.length;
                for (let i = 0; i < len; ++i) {
                    const k = keys[i];
                    let node2 = node.more;
                    if (node2 === void (0))
                        node.more = node2 = {};
                    let node3 = node2[k];
                    if (node3 === void (0))
                        node2[k] = node3 = {};
                    node = JsonTrieTerm.modifyWithVarsRec(key[k], emptyObjectUnless, node3, varMap);
                }
                return node.empty = f(node.empty, varMap);
            }
        }
        else if (type === 'undefined') {
            return curr.undefined = f(curr.undefined, varMap);
        }
        else {
            let node = curr[type];
            if (node === void (0))
                curr[type] = node = {};
            return node[key] = f(node[key], varMap);
        }
    }
    static minusRecObject(curr, other, cont) {
        if ('empty' in other && 'empty' in curr) {
            if (cont(curr.empty, other.empty)) {
                delete curr.empty;
            }
        }
        if (!('more' in other))
            return;
        const otherMore = other.more;
        if (!('more' in curr))
            return;
        const currMore = curr.more;
        for (const k in otherMore) {
            if (!(k in currMore))
                continue;
            const otherNode = otherMore[k];
            const node = currMore[k];
            for (const type in otherNode) {
                switch (type) {
                    case 'array':
                        JsonTrieTerm.minusRecArray(node.array, otherNode.array, (c, o) => (JsonTrieTerm.minusRecObject(c, o, cont), isEmptyObject(c)));
                        if (isEmptyObject(node.array))
                            delete node.array;
                        break;
                    case 'object':
                        JsonTrieTerm.minusRecObject(node.object, otherNode.object, (c, o) => (JsonTrieTerm.minusRecObject(c, o, cont), isEmptyObject(c)));
                        if (isEmptyObject(node.object))
                            delete node.object;
                        break;
                    case 'null':
                    case 'undefined':
                        const currt = node[type];
                        const othert = otherNode[type];
                        JsonTrieTerm.minusRecObject(currt, othert, cont);
                        if (isEmptyObject(currt))
                            delete node[type];
                        break;
                    case 'number':
                    case 'boolean':
                    case 'string':
                    case 'variable':
                        const nodet = node[type];
                        const otherNodet = otherNode[type];
                        for (const k in otherNodet) {
                            if (k in nodet) {
                                const currk = nodet[k];
                                const otherk = otherNodet[k];
                                JsonTrieTerm.minusRecObject(currk, otherk, cont);
                                if (isEmptyObject(currk))
                                    delete nodet[k];
                            }
                        }
                        if (isEmptyObject(nodet))
                            delete node[type];
                        break;
                }
            }
            if (isEmptyObject(node))
                delete currMore[k];
        }
        if (isEmptyObject(currMore))
            delete curr.more;
    }
    static minusRecArray(curr, other, cont) {
        for (const type in other) {
            if (!(type in curr))
                continue;
            switch (type) {
                case 'empty':
                    if (cont(curr.empty, other.empty)) {
                        delete curr.empty;
                    }
                    break;
                case 'array':
                    JsonTrieTerm.minusRecArray(curr.array, other.array, (c, o) => (JsonTrieTerm.minusRecArray(c, o, cont), isEmptyObject(c)));
                    if (isEmptyObject(curr.array))
                        delete curr.array;
                    break;
                case 'object':
                    JsonTrieTerm.minusRecObject(curr.object, other.object, (c, o) => (JsonTrieTerm.minusRecArray(c, o, cont), isEmptyObject(c)));
                    if (isEmptyObject(curr.object))
                        delete curr.object;
                    break;
                case 'null':
                case 'undefined':
                    const currt = curr[type];
                    const othert = other[type];
                    JsonTrieTerm.minusRecArray(currt, othert, cont);
                    if (isEmptyObject(currt))
                        delete curr[type];
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                case 'variable':
                    const node = curr[type];
                    const otherNode = other[type];
                    for (const k in otherNode) {
                        if (k in node) {
                            const currk = node[k];
                            const otherk = otherNode[k];
                            JsonTrieTerm.minusRecArray(currk, otherk, cont);
                            if (isEmptyObject(currk))
                                delete node[k];
                        }
                    }
                    if (isEmptyObject(node))
                        delete curr[type];
                    break;
            }
        }
    }
    static minusRec(curr, other) {
        for (const type in other) {
            if (!(type in curr))
                continue;
            switch (type) {
                case 'array':
                    JsonTrieTerm.minusRecArray(curr.array, other.array, () => true);
                    if (isEmptyObject(curr.array))
                        delete curr.array;
                    break;
                case 'object':
                    JsonTrieTerm.minusRecObject(curr.object, other.object, () => true);
                    if (isEmptyObject(curr.object))
                        delete curr.object;
                    break;
                case 'null':
                case 'undefined':
                    delete curr[type];
                    break;
                case 'number':
                case 'boolean':
                case 'string':
                case 'variable':
                    const node = curr[type];
                    const otherNode = other[type];
                    for (const k in otherNode) {
                        delete node[k];
                    }
                    if (isEmptyObject(node))
                        delete curr[type];
                    break;
            }
        }
    }
}
//# sourceMappingURL=json-trie.js.map