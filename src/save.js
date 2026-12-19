import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {parts,pack} from './model'
export async function save(model){
 const root=new T.Group(), materials=new Map(), geometry=new T.BoxGeometry()
 root.name='TG Blocks'
 try{
 for(const [id,,size,center] of parts){
   const group=new T.Group(); group.name=id; group.position.set(...center);root.add(group)
   for(const {x,y,z,w,h,d,color} of pack(model[id]||{},size)){
     if(!materials.has(color))materials.set(color,new T.MeshStandardMaterial({color}))
     const mesh=new T.Mesh(geometry,materials.get(color))
     mesh.scale.set(w,h,d); mesh.position.set(x+(w-size[0])/2,y+(h-size[1])/2,z+(d-size[2])/2);group.add(mesh)
   }
 }
 const buffer=await new GLTFExporter().parseAsync(root,{binary:true})
 const url=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}))
 const a=document.createElement('a');a.href=url;a.download='tgblocks-character.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
 }finally{geometry.dispose();materials.forEach(m=>m.dispose())}
}
