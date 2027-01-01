#!/usr/bin/env node
/*
 * Publish check (v0.15.0, Release E): nothing that names a person, a brand or a reference file goes out with the app.
 *
 *   node tools/publish-check.js          scans every file that goes in the public repo (see PRIVATE below) and the built page
 *   node tools/publish-check.js --list   lists those files
 *
 * build.js runs the same scan on the built page and on src/, and refuses to finish if anything is found.
 *
 * The words are kept as FNV-1a hashes, so this file doesn't spell out the words it keeps out. Text is split into words
 * (letters, digits, inner "-" or "'"), and every run of one to three words is hashed: lower-cased for most entries, as
 * written for the few (marked "=") that are also ordinary English words when not capitalised. To add a word, hash it with
 * `node tools/publish-check.js --hash "word"` (add --case for an as-written entry) and add the result to DENY2.
 * A name nobody has listed yet can't be stopped, so the check also reports (never fails on) capitalised words in the middle of a
 * sentence, in the text people read, that aren't in tools/proper-nouns.txt. That list is public: only words meant to be seen.
 * A reference file name is a literal file name with an STL, 3MF, STEP or OBJ extension that the app doesn't make itself.
 */
"use strict";
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const { problems, IMAGE } = require("./image-meta.js");
const ROOT = path.join(__dirname, "..");
const DENY = new Set(["d59947bc","05388e22","0a6a5f51","b18e5cf0","1248b19c","aa96571b","5fe4f1a4","be74e4f0","547c8cd7","96d66865","1abe8d8f","3ee26af0",
  "1cbe90b5","40e26e16","932a60be","2a7a43b6","cd34522c","28261bc6","a9f556ca","8a4fb2ca","e971f4a8","0973d840","154e66b5","dde2174b","86448ada","80105502",
  "6c4de636","7ac2a24d","7b6d52c2","64809865","7598eb7f","a1552974","11586417","754eb48e","78481620","77c30842","0fbf50df","eedda417","77f0f352","b284c062",
  "62eab693","e96df0ba","65e7116a","3eff7382","aea9ec12","e3f36bba","2a6f4636","b77a394c","db7c6b24","e923c0f9","1030af7d","f3c40787","95471e69","291fe0ff",
  "cbdd6e2f","34f8eb26","a25022c9","1d91dc92","e6c48a1a","c5b34cb4","c328ca2a","2182e419","2293b4c7","411b5431","3bd4c977","984b5058","0a26998d","6e5519df","bb32d7be","8bfc207f","2fa13c53","f7028f55","19aef914",
  "=fd5c8c92","=07a12011","=b785053c","=ac89b403","=7d376697","=d2ee4e1a","=5357c2ac","=125fce5c"]);
// v0.36.0 (Next_Level_Roadmap_Spec.md R1.6): names the research met or could meet. Each entry is the quick 32-bit hash, then the
// start of the word's SHA-256: the first finds a candidate, the second confirms it, so a longer list never stops a build by
// chance. "=" as above. The list of words behind them is private and isn't in this repo.
const DENY2 = new Map([
  "011ffef8:6526906f045aaab2", "02576b88:0e4e5723e92fee50", "03d8dae5:c4cd7a05e83ff0c5", "05388e22:6e5806546e81e07b", "055eb51f:943c3eeb252dbd17", "05a957af:4465f52a13a9c0e7",
  "06f02507:3f71c5990be63d7b", "07b5d123:75f3e6dc4fa8cf28", "0854c46d:2976b23a102ba4d6", "0973d840:601ac114d9e24a2b", "097a1dea:9a4d2fa8479a66ab", "0a6a5f51:57d9ec408c5752da",
  "0af1b681:ae00a377455cede3", "0b1ad27f:446edff2dbf35ce9", "0d33d180:60e61ccf1057eb17", "0e69cf70:2f6195f16911480d", "0e9c0ded:cbc62794911ff31b", "0f431b06:55d194e0f3452b2d",
  "0fa83592:e41e3e13a319ead7", "11586417:9e48bad6e31c1282", "116baeb3:049d097ca66ce5d9", "11717617:4212f2e70fe918ce", "118d3b10:7ba89e0f2b5f133f", "12369352:52b4f7b6c5b52d1b",
  "1248b19c:3d4552f7734e463a", "128939eb:b146ad75e4983924", "146b0061:bc02343d42862de0", "149be57e:e4b6e317f07ae958", "154e66b5:546fc6e297cf2037", "156816b9:8417659f46b5b43b",
  "15bba2e7:2071e8771c6c7a90", "169dce07:8b8bb6b78c8adb41", "16c3e09e:d9dda6b4cb6fe8c9", "16e0db77:81f748fdd0ba955f", "17589956:9cb086a585e773f0", "19d255ca:5a617446e754d17f",
  "1a3f360d:7f2ba8b8cbe84653", "1abe8d8f:b2ce5e0fea784100", "1b19793a:0d0567431172d8cf", "1cbe90b5:d40473cfe6b49deb", "1e338db4:2346a98c1ed7de05", "1e87cc26:59d5e3af4276c918",
  "1ea19347:23d3c83b4991b2a0", "20628bb9:917ebb3396b2ff2e", "209fca10:30bac36307cb14d2", "20a5ee6c:dfbf85cc71c7dd60", "20e760b9:6029524e13b97334", "2162d7f4:e00a24de8f590529",
  "21e89c0e:402342b0d037511b", "2293b4c7:fa26bc8188dfd9b4", "232c53d0:784109ed21a6f7c6", "23f16502:cc49c3897290a505", "242800ef:88dbe4fbbb440eca", "2491bb6a:0b6ffe52668e4e89",
  "2586fcfc:7c7830c084e65de4", "265d1f24:d62f25a413916341", "265d712b:179e47392c6f3a1d", "28261bc6:7fa64bec47f2548f", "290989a8:ead81d60524d2b67", "291fe0ff:7d2d2750a5820ff3",
  "29b0ac8a:cffdbb04a672e788", "2a69ec89:cbfedb5a4fd3604e", "2a6f4636:69b21112c1551f98", "2acdab75:e1fd280b0d96bcf1", "2af607b4:ce409c401c60f34c", "2b6c4f96:16fce6c74afc4640",
  "2bff7bae:062c86edd6a4a450", "2e155948:dcdbbdc158455514", "2fe3dc45:f417d48787a1d9a7", "305cf45b:644bfe92f3793257", "308eca7a:da0d49e08dfcfed0", "31606cd3:6f0b36990479d07f",
  "32066455:a9aa319f40ddff4a", "32a06a98:a45a4426d60e97ce", "33cfa190:d6ba1dec7c6b3064", "34c28aa0:d222a18d6474d081", "36a59f13:1363d10f50ff9793", "3852a98b:c445a056e821a609",
  "39591e3e:6e88901f5d1c7203", "396f2948:91a709e964fc7f67", "3a045a44:eb31f08f35f9d6e9", "3a2ed54f:8a9ed1258779a575", "3a860f2a:9387521a2c951e5e", "3b045bd7:324444b32d748c1c",
  "3ee26af0:3062038bb5801025", "3eff7382:4bff358ac1b68f22", "3fa7b955:a621516dc673e4f2", "411b5431:cbc1416a038962b3", "413d5626:48a953ac4a2b2d7f", "415ca14c:2d00c27bd0b4a6aa",
  "4174f24a:0488ac68cb8f3821", "4192b9cd:066908c5ac7eb531", "421787c5:a2138c4b4952ecd1", "445b2e01:c463c36ef981d633", "475c137f:18dc7a753124fbf5", "49076571:d5b9b3745d3d3ea0",
  "4927a9f8:bc02f7ea3fb79532", "4a556356:db306f7dcfbecfb5", "4db6c7de:5bb207ceed44fe00", "4e25edb1:6d0f466fe3796207", "4ebde93d:2551860a2398876e", "4f449ecf:047364b9be67f665",
  "50a223c1:09b7b4bebb61f328", "51202a56:96e3955426b1ce0c", "5209de93:712544e471c71dc1", "52a1b4db:907c590f30334e62", "537801fd:a2da8a3b6b770fcc", "53f17ddc:f2407af1460b497a",
  "543cbc7d:57e4b2acdceb8469", "547c8cd7:f2c749e8a8901812", "551a7a0d:40fc6718a81fe76c", "56124903:e336212f4de3e14d", "56bc2265:684408e842771b2b", "5706c951:359abbd379335112",
  "57ca672d:f7a6b95ace7caedc", "58564d67:1e7874eb5255ad2a", "595ef624:7358bd4ec877e1b6", "5b14aa8a:ee4ce44664383c10", "5c14a3d1:398878a60eadbafd", "5c6e7131:3d59f7548e1af215",
  "5cccb234:3b3e64e780a9df9e", "5fe4f1a4:8003d7a346c2e3e5", "630204ae:c7ad2ac22b4500bd", "63e75aae:090a891316708a02", "64809865:d254fa846ea7252e", "64dcdd80:270d19a94a40ef88",
  "659f09c6:550ab768c128963a", "67680256:e3e88b19cef59c9d", "6937a96d:07eb034ef7119f31", "6ad4f7bc:c10d5ad37ebc42bb", "6c4de636:a06a2b6f3b1a0995", "6d5d6cce:c39006dae3d2cc34",
  "6f9c3d92:1c6a5100a2b04eca", "707d8f86:c1c8055b208bd57f", "70e646d1:c66d53f2ef81d32c", "71887c28:86084348da38e65b", "71b179e0:ecf66e4be29a5eb1", "72057460:a8715f584dc96aa4",
  "726791c2:c19f52d9e9122079", "741cc7ca:42e8b21d7fcb601c", "754eb48e:20d1a141586e97cc", "7598eb7f:337b8d2c1e132acd", "772f534c:546222bb1baee8d2", "77aed3ae:d26d8c7a2b7795a0",
  "77c30842:cbc17ed4ed1a1132", "77f0f352:ef35ee2fbf0b1463", "7803726a:349e5982e84c0d5b", "78481620:eede37dac5fe7db5", "79ccbb74:743598aceb5d73b9", "7ac2a24d:ab25bef055b08c15",
  "7b2077bb:929d30f6d65cd998", "7deeb595:07d63786a5ed7c8f", "7e6d4cbd:3f5468f5632382dd", "7f8db46a:8e18a8cb1e555dac", "7fd2906a:4d13e1dbe7ab3f90", "80105502:c3a4a2119d4dede8",
  "80b18855:49e87c76248b3924", "82d9ad61:186fd51ae8fb286e", "85cdc855:a8753497b892d0b5", "86448ada:1be38c43b06c580e", "876f9370:8a45ff8510cba47f", "87d2dc56:4f9fc65213707857",
  "88550e72:3680847e9e9b899a", "8933964f:53bbab8d584bdcf2", "8a4fb2ca:7d399e9ab94cda89", "8bfc207f:6995edd5cd85b1b5", "8c85568c:d7377ab17b2b3715", "8f7773d0:ef489f1c0b212508",
  "91276893:71e694e6501152f3", "919c73d9:0ce8baf1eeb193fe", "91debae0:5dcf2cad5f8df5b4", "921f51c9:57167221fd86b083", "929f252d:994c8f86961e731a", "937ef734:fdd703d1a7cdcb40",
  "96d66865:9a498a766d5e4122", "9708bc3c:4466fbb8a241f66a", "9774a84d:a1a14393d26df167", "984b5058:6224cd6024c960e2", "99d73a28:ab4cf48d138b34de", "9a971ef3:00a25ec28ffdaa86",
  "9b6dd527:75e1ba2a1d20630e", "9b8a19ef:6f87dd2014d79306", "9c779c0b:1c0fae25b88967b2", "9cb4ba69:4a71c27904b98b02", "9cb92098:8b3c3d96298aaf46", "9dc78b38:1b29d683c2ebf4fe",
  "9e0e5a06:875f504c281ef558", "9eea8e42:87eb45140e3f8aae", "9efd47ec:b5c43b8d4a592beb", "9f1127ae:7915f12457326280", "9f479748:e83e0b6de1c93e39", "=07a12011:8448814dc5caff5c",
  "=0fc53dca:b329ab5e48509acf", "=12764360:85db431492aa2e86", "=33f291f2:ba965ccf73bfb8ab", "=384bb5ff:b6b21e19c6de1c96", "=38e7655e:deb8fcdd75deb16c", "=42399155:4c6fadb496cd4f7b",
  "=4707031d:481d0dfe9101c5c4", "=4fdb074c:076a56faa64e0d8f", "=5469589b:766e11b9770ba38e", "=5a7160e8:54a37813e4d7fddd", "=718e2114:2c611862ab8b2797", "=73e89a2d:4dbff4bb889505ae",
  "=7aaa2f53:df18df5aedcb9ef7", "=7e59d902:1f0cc9c91ce64379", "=a3315252:013eacff667a47fc", "=b785053c:1aa4f3d6ea5b4c93", "=cf891ba9:5291fc557fe24f9d", "=d07969d1:307891a3356c3f07",
  "=d2ee4e1a:157ddc59b5e4e7ca", "=fd5c8c92:a2ee8520e7b0ece1", "=ff5fb073:7c38dade6f8aac25", "a08010e9:7a379d87c8ae81da", "a0d5c5b9:74fece4acc492ab7", "a1081d07:c2c026fd819e0a01",
  "a1552974:b942714f0ecb8e42", "a1b251aa:17453037ead0cacf", "a2124f90:e0d682a1f388d2a4", "a24c3992:8bc04287fded89ba", "a3b834e3:70081c7d7c767c78", "a3be6651:b1b0eba4b23c4f1f",
  "a5082a48:b428c745c4f7b50b", "a614f7dd:c70b0b054664ab52", "a88da105:1ec201e53077ee19", "a9b25e42:72ed72901bc351d5", "a9f556ca:ed41abfc01aad97d", "aa96571b:3bf112cf82eb4a5e",
  "abbb3ede:c12511bcbbd62a7b", "ac5e3142:475db0cb2f3d37aa", "acd52c20:e73048f95454a408", "ad3f81a4:9bbc525e2fe99292", "aea9ec12:7ef6b6b072de0782", "af02e2bb:9fa8ecd89b644ae8",
  "af0cdcc8:5da822e264baef06", "b0f94aed:008e8d9c49f634b4", "b1475700:68c5a4e954eaa76c", "b18e5cf0:ee6b92958a0dca6e", "b1c6b9b0:cca87a7eaee7ff73", "b433bbf0:6ab13de5a9c5958c",
  "b61d064d:e7704fe6001152e9", "b67b5226:6dda2ad91bf0426f", "b77a394c:bead4435bace442e", "b78c70cd:2534ba875da411fe", "b7b43d11:340cca8cdf5e8acc", "b7c5ca9e:24e6654bfd1ab85b",
  "b8d35465:49762afb5c3e8e4b", "b8d92073:5beeafeac2e27eae", "ba3ef905:980144e66414d1b7", "bb1bb7e8:5849f0dbde1a6968", "bb9f86e2:70f4d4c9eb024e2d", "bd300ce5:2e183f2a7a70de1c",
  "be74e4f0:b43d92ed75fe2840", "bfe544ac:dfbfbbee5ba01ce6", "c032d6c0:6b7659877bde3096", "c10eb90e:202f06a2d6da9c65", "c2c7e2d1:0f7de4dac57f2b29", "c2cf3b05:248f9a8dd8f1153f",
  "c3eb4ae0:f544ed41c4745131", "c4f31717:a5101c29cef7fa52", "c6cedcac:797207c0a8b60fa1", "c70b635c:6230c69644335503", "c7c221aa:885724a62abe03a9", "ccc602d1:cfee5c852f59e89c",
  "ccebace7:34364b9df3f35a5b", "cda4eb8e:3544bb43792fcc8c", "cee3b0e2:7e255eda90759aab", "d14321fa:371cdca36a8c8080", "d23c6067:c3f1c651267bbd04", "d35abd2a:8c5a50132b1a3f97",
  "d4aa2b7f:b9fd949d55a3db84", "d4db1072:8d60e66fa77504a9", "d5844a5e:70850de961c6cb6e", "d61e74c6:5649703edbfe3c9a", "d921a8e8:dcf9315f7c92636c", "d9fe4efb:a962954e2efe2a08",
  "dacac1d9:21bfd3eed0b0421f", "db7c6b24:85454b184328a0d5", "dbef1585:2df84a679ae22f29", "dc911ca3:81b8c84b83a8f5db", "dccba6cc:f4d35e0b16534aa1", "dd35e530:52c49d22c4256767",
  "dd70c8c5:51172ea1b39de5f9", "ddaaca0a:0c89c90e15506363", "dde2174b:c3a6cc2b04825544", "e2c30d14:b3c3d04b8a281f40", "e3a1d407:e7542f24f23ec30c", "e3f36bba:5ac7015ce8cc9f5a",
  "e614d5b6:063de0773639dd9f", "e61921fd:01b1539b30a2d85b", "e6c48a1a:1e4c2448438741e9", "e79be926:06ae26b0504973e0", "e7f9c4d5:6ed22f80faf4f887", "e88db17b:5ede56738376a8c5",
  "e9236402:8e0439289d28ae14", "e96df0ba:3f77ff4a41573e76", "e971f4a8:23f1e3af480a9453", "e9b0c8cd:6d7cd394799273e8", "ea83f94e:506ad6f9f524f1d1", "eb98a8e4:1cbf5f7334f5dfbd",
  "ec7f4ab4:281caf41ac36f3bb", "ed15075b:7695d2bb12e53809", "eeb58f71:229eb885bc4b45c7", "eedda417:c53f49425e9e6743", "ef031fec:30708e072a736931", "f0b68f72:651b8ff3460bbfcc",
  "f224adea:618fabc2166a3cff", "f237715d:f466bd845190fd1c", "f28da9a3:bd50979fc203494b", "f44cdc92:49b9e9ebf91eedb2", "f5412cd6:f28e0ae87c8bf78b", "f76ce12f:f477335f39536c61",
  "f7908e5a:4fb8b6314e47224d", "fbf95ac6:beb81d56f057aae9", "fc2d7ee9:c3a8edb129638d59", "fd3125e1:44e8dd36c54ce8a4", "feb892fb:7849cb18f8f12bd5", "ff456228:83ea33fd0738e10b",
  "ffed62ac:a199b29682b0df75",
].map(e => e.split(":")));
// file names the app makes itself (a suffix it adds to its own names), not reference files
const OWN_FILES = new Set(["_assembly_preview_NOT-FOR-PRINTING.stl"]);
const OWN_NAME = /-1to\d+(?:-x\d+)?\.(?:stl|3mf)$/i; // an accessory's own file name (stem, scale, copies)
// what stays out of the public repo: everything .gitignore lists (one list for git and for this check), and .git itself
const PRIVATE = (() => {
  let lines = []; try { lines = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").split(/\r?\n/); } catch (_) {}
  const rx = lines.map(l => l.trim()).filter(l => l && !l.startsWith("#")).map(g => {
    const dir = g.endsWith("/"), body = g.replace(/\/$/, "").replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*");
    return new RegExp("^" + body + (dir ? "/" : "(/|$)")); });
  return rx.concat([/^\.git\//]);
})();
const TEXT = /\.(js|html|css|md|json|cfg|txt|py|ps1|gitignore)$|^\.gitignore$|^LICENSE$/;

const fnv = s => { let h = 0x811c9dc5; for (const c of Buffer.from(s, "utf8")) { h ^= c; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const sha = s => crypto.createHash("sha256").update(s, "utf8").digest("hex").slice(0, 16);
// is this run of words one to keep out? low = lower-cased, raw = as written
function denied(low, raw) {
  const a = fnv(low), b = "=" + fnv(raw);
  return DENY.has(a) || DENY.has(b) || (DENY2.has(a) && DENY2.get(a) === sha(low)) || (DENY2.has(b) && DENY2.get(b) === sha(raw));
}
const WORD = /[A-Za-z0-9]+(?:['\-][A-Za-z0-9]+)*/g;
const RACK_NAME = /^roof-(?:platform|basket|crossbars)-\d+x\d+(?:-x\d+)?\.(?:stl|3mf)$/i; // v0.65.0: a roof rack's: no scale, its size
const NET_NAME = /^window-net-(?:square|diamond|triangles|honeycomb|round-holes)-\d+x\d+(?:-(?:parallelogram|triangle))?(?:-x\d+)?\.(?:stl|3mf)$/i; // v0.72.0: a window net's: no scale, its size
const FILE = /(?:^|[\s"'`(\[>=:,])([A-Za-z0-9][\w+-]*\.(?:stl|3mf|step|stp|obj))\b/gi;

// every hit in a text: { what, word, line, at }
function scanText(text) {
  const hits = [], words = [];
  let m; WORD.lastIndex = 0;
  while ((m = WORD.exec(text))) words.push({ w: m[0], at: m.index });
  for (let i = 0; i < words.length; i++) {
    if (/['-]/.test(words[i].w)) for (const part of words[i].w.split(/['-]/)) if (denied(part.toLowerCase(), part)) hits.push({ what: "word", word: words[i].w, at: words[i].at });
    let low = "", raw = "";
    for (let n = 0; n < 3 && i + n < words.length; n++) {
      // a run of words only counts across plain spaces (not across punctuation or line breaks)
      if (n && !/^ +$/.test(text.slice(words[i + n - 1].at + words[i + n - 1].w.length, words[i + n].at))) break;
      raw += (n ? " " : "") + words[i + n].w; low = raw.toLowerCase();
      if (denied(low, raw)) hits.push({ what: "word", word: raw, at: words[i].at });
    }
  }
  FILE.lastIndex = 0;
  while ((m = FILE.exec(text))) {
    const name = m[1].trim();
    if (OWN_FILES.has(name) || OWN_NAME.test(name) || RACK_NAME.test(name) || NET_NAME.test(name) || /^(?:[a-z]\w{0,3}|[A-Z])\.(?:stl|step|obj)$/i.test(name) || /\$\{/.test(name)) continue; // code (K.stl, el.step), not a file
    if (!/[\d_]/.test(name)) continue; // a bare word is code; a reference file's name has a size, a number or an underscore
    hits.push({ what: "file", word: name, at: m.index + m[0].indexOf(name) });
  }
  return hits.map(h => Object.assign(h, { line: text.slice(0, h.at).split("\n").length }));
}

function publishFiles(root = ROOT) {
  const out = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const rel = (dir ? dir + "/" : "") + e.name;
      if (PRIVATE.some(r => r.test(rel + (e.isDirectory() ? "/" : "")))) continue;
      if (e.isDirectory()) walk(rel); else out.push(rel);
    }
  })("");
  return out.sort();
}

function scanFiles(files, root = ROOT) {
  const found = [];
  for (const f of files) {
    if (scanText(f.replace(/[\/._]/g, " ")).some(h => h.what === "word")) found.push({ file: f, line: 0, what: "file name", word: f });
    // v0.32.0 (Printed_Part_Photos_Spec.md D11): an image may hold nothing but pixels (tools/image-meta.js)
    if (IMAGE.test(f)) for (const p of problems(fs.readFileSync(path.join(root, f)), f)) found.push({ file: f, line: 0, what: "image metadata", word: p });
    if (!TEXT.test(path.basename(f))) continue; // a binary file: its name only (and an image's metadata, above)
    const t = fs.readFileSync(path.join(root, f), "utf8");
    for (const h of scanText(t)) found.push({ file: f, line: h.line, what: h.what, word: h.word, ctx: t.slice(Math.max(0, h.at - 40), h.at + h.word.length + 30).replace(/\s+/g, " ") });
  }
  return found;
}

// ---- report only: capitalised words in the middle of a sentence, in the text people read (html and md) ----
const NOUNS = path.join(__dirname, "proper-nouns.txt");
const CODE = /^(?:[A-Z]{1,2}\d+(?:-[A-Z]\d+)?|[A-Z][a-z]?[0-9a-f]{6})$/; // D10, M3, a set tag: not names
const nounList = () => { try { return new Set(fs.readFileSync(NOUNS, "utf8").split(/\r?\n/).filter(l => l && !l.startsWith("#")).flatMap(l => l.trim().split(/\s+/))); } catch (_) { return new Set(); } };
function properNouns(text, allow = nounList()) {
  const plain = text.replace(/<(script|style)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->|`[^`\n]*`/gi, " ").replace(/<\/?(?:b|i|em|strong|a|span|code)\b[^>]*>/gi, "").replace(/<[^>]*>/g, "\n");
  const out = new Map(), rx = /[a-z,;] ([A-Z][A-Za-z0-9]*(?:['-][A-Za-z0-9]+)*)/g;
  let m; while ((m = rx.exec(plain))) { rx.lastIndex--; const w = m[1].replace(/'s$/, ""); if (!allow.has(w) && !CODE.test(w)) out.set(w, (out.get(w) || 0) + 1); }
  return out;
}
function reportNouns(files, root = ROOT) {
  const all = new Map(), allow = nounList();
  for (const f of files) if (/\.(html|md)$/.test(f) && f !== "rock_slider_skid_designer.html")
    for (const [w, n] of properNouns(fs.readFileSync(path.join(root, f), "utf8"), allow)) { const e = all.get(w) || { n: 0, file: f }; e.n += n; all.set(w, e); }
  return all;
}

module.exports = { scanText, scanFiles, publishFiles, fnv, sha, PRIVATE, properNouns, reportNouns, DENY2 };

if (require.main === module) {
  const a = process.argv.slice(2);
  if (a[0] === "--hash") { const w = a[1] || "", c = a.includes("--case"); const v = c ? w : w.toLowerCase(); console.log((c ? "=" : "") + fnv(v) + ":" + sha(v)); process.exit(0); }
  const files = publishFiles();
  if (a.includes("--list")) { console.log(files.join("\n")); console.log(`\n${files.length} files`); process.exit(0); }
  const found = scanFiles(files);
  for (const h of found) console.log(`${h.file}:${h.line}  ${h.what} "${h.word}"  …${h.ctx || ""}…`);
  console.log(found.length ? `\nPUBLISH CHECK FAILED: ${found.length} hits in ${new Set(found.map(h => h.file)).size} files` : `publish check: ${files.length} files clean`);
  const nouns = reportNouns(files);
  if (nouns.size) console.log(`to look at (not a failure): ${nouns.size} capitalised word${nouns.size === 1 ? "" : "s"} not in tools/proper-nouns.txt: ` + [...nouns].map(([w, e]) => `${w} (${e.file})`).join(", "));
  process.exit(found.length ? 1 : 0);
}
