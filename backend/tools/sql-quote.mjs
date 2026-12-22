// Deterministic delimiters must not collide with reviewed catalog text inside DO bodies.
export function doBlock(body){let index=0,tag;do{tag='$wms_block_'+index+++'$';}while(body.includes(tag));return 'DO '+tag+body+tag+';';}
