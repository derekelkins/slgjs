import { Variable } from './unify';
export class ELTrie {
    constructor(trie = {}) {
        this.trie = trie;
    }
    insert(row) {
        let parent = this.trie;
        let k = row[0];
        for (const c of row[1]) {
            if (c.type === '.') {
                const curr = parent[k];
                if (curr === null || curr === undefined) {
                    const children = {};
                    parent[k] = { type: '.', children };
                    parent = children;
                }
                else if (curr.type === '!') {
                    const children = { [curr.key]: curr.child };
                    parent[k] = { type: '.', children };
                    parent = children;
                }
                else {
                    parent = curr.children;
                }
                k = c.key;
            }
            else {
                const curr = parent[k];
                if (curr === null || curr === undefined || curr.type === '.') {
                    const child = { type: '!', key: k, child: null };
                    parent[k] = child;
                    parent = child;
                }
                else {
                    parent = curr;
                }
                k = 'child';
            }
        }
        if (!(k in parent)) {
            parent[k] = null;
        }
    }
    remove(row) {
        let parent = this.trie;
        let k = row[0];
        let curr = parent[k];
        for (const c of row[1]) {
            if (curr === undefined || curr === null) {
                return;
            }
            if (curr.type === '.') {
                parent = curr.children;
                k = c.key;
                curr = parent[k];
            }
            else {
                if (c.key !== curr.key) {
                    return;
                }
                curr = curr.child;
            }
        }
        delete parent[k];
    }
    *match(pat, sub) {
        const root = this.trie;
        const kv = pat[0] instanceof Variable ? sub.lookupAsVar(pat[0]) : pat[0];
        if (kv instanceof Variable) {
            for (const k of Object.keys(root)) {
                yield* ELTrie.matchRec(pat[1], 0, sub.bind(kv, k), root[k]);
            }
        }
        else {
            const curr = root[kv];
            if (curr === undefined) {
                return;
            }
            else {
                yield* ELTrie.matchRec(pat[1], 0, sub, curr);
            }
        }
    }
    static *matchRec(row, ix, sub, curr) {
        if (ix >= row.length) {
            yield sub;
            return;
        }
        if (curr === null) {
            return;
        }
        const type = row[ix].type;
        const kv = row[ix].key instanceof Variable ? sub.lookupAsVar(row[ix].key) : row[ix].key;
        if (kv instanceof Variable) {
            if (curr.type === '!') {
                yield* ELTrie.matchRec(row, ix + 1, sub.bind(kv, curr.key), curr.child);
            }
            else {
                const children = curr.children;
                const keys = Object.keys(children);
                if (type === '!' && keys.length !== 1) {
                    return;
                }
                for (const k of keys) {
                    yield* ELTrie.matchRec(row, ix + 1, sub.bind(kv, k), children[k]);
                }
            }
        }
        else {
            if (curr.type === '.') {
                const next = curr.children[kv];
                if (type === '!' && Object.keys(curr.children).length !== 1) {
                    return;
                }
                yield* ELTrie.matchRec(row, ix + 1, sub, next);
            }
            else if (kv === curr.key) {
                yield* ELTrie.matchRec(row, ix + 1, sub, curr.child);
            }
        }
    }
    matchCont(pat, sub, k) {
        let root = this.trie;
        let kv = pat[0] instanceof Variable ? sub.lookupAsVar(pat[0]) : pat[0];
        if (kv instanceof Variable) {
            for (const key of Object.keys(root)) {
                ELTrie.matchContRec(pat[1], 0, sub.bind(kv, key), root[key], k);
            }
        }
        else {
            const curr = root[kv];
            if (curr === undefined) {
                return;
            }
            else {
                ELTrie.matchContRec(pat[1], 0, sub, curr, k);
            }
        }
    }
    static matchContRec(row, ix, sub, curr, k) {
        if (ix >= row.length) {
            k(sub);
            return;
        }
        if (curr === null) {
            return;
        }
        const type = row[ix].type;
        const kv = row[ix].key instanceof Variable ? sub.lookupAsVar(row[ix].key) : row[ix].key;
        if (kv instanceof Variable) {
            if (curr.type === '!') {
                ELTrie.matchContRec(row, ix + 1, sub.bind(kv, curr.key), curr.child, k);
            }
            else {
                const children = curr.children;
                const keys = Object.keys(children);
                if (type === '!' && keys.length !== 1) {
                    return;
                }
                for (const key of keys) {
                    ELTrie.matchContRec(row, ix + 1, sub.bind(kv, key), children[key], k);
                }
            }
        }
        else {
            if (curr.type === '.') {
                const next = curr.children[kv];
                if (type === '!' && Object.keys(curr.children).length !== 1) {
                    return;
                }
                ELTrie.matchContRec(row, ix + 1, sub, next, k);
            }
            else if (kv === curr.key) {
                ELTrie.matchContRec(row, ix + 1, sub, curr.child, k);
            }
        }
    }
}
//# sourceMappingURL=el-trie.js.map