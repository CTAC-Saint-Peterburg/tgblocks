export const parts = [
  ['head','Голова',[8,8,8],[0,28,0]],
  ['torso','Туловище',[8,12,4],[0,18,0]],
  ['leftArm','Левая рука',[4,12,4],[6,18,0]],
  ['rightArm','Правая рука',[4,12,4],[-6,18,0]],
  ['leftLeg','Левая нога',[4,12,4],[2,6,0]],
  ['rightLeg','Правая нога',[4,12,4],[-2,6,0]]
]
export const key = (x,y,z) => [x,y,z].join(',')
export function pack(cells, [width,height,depth]){
  const free = new Map(Object.entries(cells)), boxes = []
  for(let y=0;y<height;y++) for(let z=0;z<depth;z++) for(let x=0;x<width;x++){
    const color=free.get(key(x,y,z))
    if(!color) continue
    let w=1,h=1,d=1
    while(x+w<width && free.get(key(x+w,y,z))===color) w++
    const matches=(dy,dz)=>Array.from({length:w},(_,i)=>free.get(key(x+i,y+dy,z+dz))===color).every(Boolean)
    while(z+d<depth && matches(0,d)) d++
    while(y+h<height && Array.from({length:d},(_,j)=>matches(h,j)).every(Boolean)) h++
    for(let i=0;i<w;i++) for(let j=0;j<h;j++) for(let k=0;k<d;k++) free.delete(key(x+i,y+j,z+k))
    boxes.push({x,y,z,w,h,d,color})
  }
  return boxes
}
