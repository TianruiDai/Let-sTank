// Metres in the shared terrain frame. Sight breaks while a silhouette still
// has some contrast; beyond the far bank even masonry merges into the sky.
export const FOG_SIGHT=56, FOG_NEAR=5, FOG_FAR=82, FOG_COLOR=0x9bbac1;

// The engine's linear fog uses forward depth. At a wide FOV an enemy
// would otherwise reappear at the edge of the screen, then vanish when
// centred. Interpolate the view vector before taking its length (important
// for large river triangles). Other modes use exponential fog unchanged.
export function radialFog(chunks){
  if(chunks.fog_pars_vertex.includes('vMistVector'))return;
  const linear=code=>'\n#if defined( USE_FOG ) && ! defined( FOG_EXP2 )\n'+code+'\n#endif\n';
  const decl=linear('varying vec3 vMistVector;');
  const depth=/smoothstep\(\s*fogNear,\s*fogFar,\s*vFogDepth\s*\)/;
  if(!depth.test(chunks.fog_fragment))return;
  chunks.fog_pars_vertex+=decl;
  chunks.fog_pars_fragment+=decl;
  chunks.fog_vertex+=linear('vMistVector = mvPosition.xyz;');
  chunks.fog_fragment=chunks.fog_fragment.replace(depth,'smoothstep( fogNear, fogFar, length(vMistVector) )');
}
