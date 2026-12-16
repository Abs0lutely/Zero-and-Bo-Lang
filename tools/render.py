import bpy as b,math,os,sys
from math import sin,cos,pi
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
s=b.context.scene
s.render.engine='CYCLES'
s.cycles.samples=20
s.cycles.max_bounces=4
s.cycles.use_denoising=False
s.render.film_transparent=True
s.world=b.data.worlds.new('room')
s.world.color=(.23,.24,.28)
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
def material(col,m=.16,r=.28):
 a=b.data.materials.new(str(col));a.use_nodes=True
 p=a.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*col,1)
 p.inputs['Roughness'].default_value=r
 p.inputs['Metallic'].default_value=m
 return a
R=material((.82,.016,.007),.27,.255)
W=material((.9,.86,.76))
B=material((.023,.025,.031),.48,.255)
G=material((.09,.095,.10),.6)
S=material((.55,.53,.5),.86,.24)
def obj(o,m,bevel=.0,parent=None,rot=(0,0,0)):
 o.data.materials.append(m)
 if bevel:
  v=o.modifiers.new('round','BEVEL');v.width=bevel;v.segments=4
  o.modifiers.new('normal','WEIGHTED_NORMAL')
 o.parent=parent;o.rotation_euler=rot
 return o
def group(loc=(0,0,0),rot=(0,0,0)):
 o=b.data.objects.new('g',None);s.collection.objects.link(o);o.location=loc;o.rotation_euler=rot;return o
def box(loc,d,m,w=.02,p=None,r=(0,0,0)):
 b.ops.mesh.primitive_cube_add(size=1,location=loc)
 o=b.context.object
 for v in o.data.vertices:v.co=(v.co.x*d[0],v.co.y*d[1],v.co.z*d[2])
 return obj(o,m,w,p,r)
def cyl(loc,rad,h,m,w=.02,p=None,r=(0,0,0),n=80):
 b.ops.mesh.primitive_cylinder_add(vertices=n,radius=rad,depth=h,location=loc)
 return obj(b.context.object,m,w,p,r)
def ball(loc,rad,m,p=None):
 b.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=rad,location=loc)
 b.ops.object.shade_smooth()
 return obj(b.context.object,m,0,p)
def lathe(profile,m,p):
 verts=[];f=[];n=96
 for i,(r,z) in enumerate(profile):
  for j in range(n):
   a=2*pi*j/n;verts.append((r*cos(a),r*sin(a),z))
   if i:
    k=i*n+j;l=i*n+(j+1)%n;f.append((k-n,l-n,l,k))
 mesh=b.data.meshes.new('lathe');mesh.from_pydata(verts,[],f)
 o=b.data.objects.new('lathe',mesh);s.collection.objects.link(o)
 for poly in mesh.polygons:poly.use_smooth=True
 obj(o,m,0,p);v=o.modifiers.new('finish','SUBSURF');v.levels=2;v.render_levels=2
def chess(x,y,m,t,sz=1,z=0,rot=(0,0,0)):
 p=group((x,y,z),rot);p.scale=(sz,)*3
 prof=[(0,0),(.65,0),(.7,.025),(.71,.075),(.71,.12),(.69,.15),(.66,.17),(.65,.2),(.71,.23),(.71,.3),(.67,.37),(.61,.43),(.49,.5),(.49,.52),(.55,.54),(.55,.59),(.51,.62),(.47,.64),(.32,.81),(.22,1.23),(.21,1.55),(.24,1.62),(.38,1.65),(.42,1.69),(.42,1.73),(.4,1.76),(.32,1.79),(.3,1.84),(.35,1.88),(.35,1.91),(.3,1.94),(.2,1.95),(0,1.95)]
 lathe(prof,m,p)
 cyl((0,0,.175),.667,.028,S if m!=R else W,.009,p)
 if t=='pawn':ball((0,0,2.18),.39,m,p)
 if t=='king':
  lathe([(0,1.91),(.27,1.91),(.29,2.01),(.36,2.25),(.49,2.47),(.5,2.54),(.49,2.57),(.31,2.6),(.17,2.66),(.09,2.68),(0,2.68)],m,p)
  box((0,0,2.95),(.16,.16,.64),m,.022,p);box((0,0,3.025),(.52,.16,.15),m,.02,p)
 if t=='queen':
  lathe([(0,1.9),(.24,1.9),(.25,2.02),(.43,2.39),(.49,2.48),(.48,2.51),(.32,2.52),(.27,2.6),(.17,2.68),(0,2.71)],m,p)
  for i in range(10):
   a=i*pi/5;ball((.43*sin(a),.43*cos(a),2.53),.072,m,p)
  ball((0,0,2.74),.115,m,p)
def look(o,to):o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
def light(x,y,z,size,power,col=(1,1,1)):
 b.ops.object.light_add(type='AREA',location=(x,y,z));o=b.context.object;o.data.shape='DISK';o.data.size=size;o.data.energy=power;o.data.color=col;look(o,(0,0,1))
def render(name,scale,at=(0,0,0),pos=(3,-9,4),hero=False):
 b.ops.object.camera_add(location=pos);s.camera=b.context.object;look(s.camera,at);s.camera.data.type='ORTHO';s.camera.data.ortho_scale=scale
 light(-4,-4,7,4,840,(1,.93,.85));light(4,2,5,3,1050,(1,.16,.09) if hero else (1,.76,.68));light(-3,4,4,3,820,(.8,.85,1));light(4,-4,2,3,180)
 s.render.resolution_x,s.render.resolution_y=(1536,620) if hero else (420,380)
 s.render.filepath=os.getcwd()+'/src/art/'+name+'.png'
 b.ops.render.render(write_still=True)
 b.ops.object.select_all(action='SELECT');b.ops.object.delete()
if 'hero' in sys.argv:
 for i in range(-8,9):
  for j in range(-5,4):box((i*1.53,j*1.53,-.11),(1.53,1.53,.22),B if (i+j)%2 else G,.015)
 chess(.1,.1,B,'king',1.16,rot=(0,0,.04))
 chess(-1.55,.16,W,'queen',.93)
 chess(1.6,.35,R,'pawn',.79)
 chess(-3.1,.15,R,'pawn',.58)
 chess(-2.1,-1.57,B,'pawn',.73)
 chess(.17,2.45,W,'pawn',.64)
 chess(2.96,1.45,B,'queen',.83)
 chess(2.04,-1.43,W,'pawn',.84,.57,(0,-1.44,.19))
 render('hero',11.9,(-.55,0,1.43),(4.6,-16,6.1),True)
if 'tiles' in sys.argv:
 p=group((0,0,0),(1.18,-.38,-.22))
 cyl((0,0,0),1,.5,R,.08,p);cyl((0,0,.26),.9,.07,S,.02,p);cyl((0,0,.30),.84,.08,B,.035,p)
 for i in range(60):
  a=i*pi/30;box((.726*sin(a),.726*cos(a),.344),(.034 if i%5==0 else .014,.14 if i%5==0 else .062,.012),W,.005,p,(0,0,-a))
 for a,l,m in [(-.62,.42,W),(.95,.66,R)]:box((l/2*sin(a),l/2*cos(a),.37),(.065,l,.04),m,.018,p,(0,0,-a))
 cyl((0,0,.4),.082,.07,R,.02,p)
 for a,m in [(0,S),(.75,R),(-.75,B)]:
  cyl((1.04*sin(a),1.04*cos(a),0),.084,.22,S,.01,p,(pi/2,0,-a))
  cyl((1.19*sin(a),1.19*cos(a),0),.19,.16,m,.027,p,(pi/2,0,-a))
 render('0',3,(0,0,.1))
 for x,y,k,m in [(-.59,.3,5,B),(.49,.49,8,R),(-.1,-.65,3,W)]:
  for i in range(k):
   z=i*.177;p=group((x,y,z),(0,0,i*.21))
   cyl((0,0,0),.55,.17,m,.026,p)
   c=W if m!=W else B
   for j in range(8):
    a=j*pi/4;box((.49*cos(a),.49*sin(a),0),(.12,.114,.173),c,.009,p,(0,0,a))
   cyl((0,0,.083),.407,.011,c,.003,p);cyl((0,0,.088),.38,.01,m,.004,p)
   cyl((0,0,.093),.17,.012,c,.003,p,n=4)
 render('1',2.93,(0,0,.64))
 for at,m,scale,rot in [((.31,.22,.24),W,1.26,(.25,-.3,.55)),((-.54,-.66,-.36),R,.94,(.15,.17,-.3))]:
  p=group(at,rot);p.scale=(scale,)*3;box((0,0,0),(1,1,1),m,.155,p)
  for face,dots in enumerate([[(0,0)],[(-1,-1),(1,1),(1,-1),(-1,1),(0,0)],[(-1,-1),(1,1),(0,0)],[(1,1),(-1,-1)]]):
   for u,v in dots:
    x=u*.238;y=v*.238
    cyl([(x,y,.5),(x,-.5,y),(.5,x,y),(-.5,x,y)][face],.13 if not face else .083,.012,(R if not face else B) if m==W else W,.006,p,[(0,0,0),(pi/2,0,0),(0,pi/2,0),(0,pi/2,0)][face])
 render('2',2.94)
 for x,y,h,m in [(-.8,0,.7,W),(0,0,1.23,R),(.8,0,.46,G)]:
  box((x,y,h/2),(.74,.85,h),m,.035);cyl((x-.18,0,h+.44),.026,.88,S);ball((x-.18,0,h+.91),.048,S)
  box((x+.1,0,h+.69),(.56,.052,.33),m,.018)
 render('3',2.97,(0,0,1),(4,-9,5))
 for i,m in enumerate([W,G,R]):
  a=i*pi*2/3;p=group((0,0,0),(0,0,a))
  pts=[(r*cos(t*1.34/30),r*sin(t*1.34/30)) for r,ts in [(.72,range(31)),(1.08,reversed(range(31)))] for t in ts]
  pts[31:31]=[(r*cos(t),r*sin(t)) for r,t in [(.49,1.34),(.92,1.96),(1.3,1.34)]]
  c=b.data.curves.new('arrow','CURVE');c.dimensions='2D';c.extrude=.12;c.bevel_depth=.026
  spline=c.splines.new('POLY');spline.points.add(len(pts)-1);spline.use_cyclic_u=True
  for q,(x,y) in zip(spline.points,pts):q.co=(x,y,0,1)
  o=b.data.objects.new('arrow',c);s.collection.objects.link(o);obj(o,m,0,p)
 render('4',3.12,(0,0,0),(3,-5,8))
 for i,m in enumerate([B,R,W]):
  p=group(((i-1)*.54,(i-1)*.14,.23 if i==1 else 0),(0,(i-1)*.35,0))
  box((0,0,0),(1.09,.1,1.69),m,.05,p)
  c=b.data.curves.new('q','FONT');c.body='?';c.size=1.23;c.align_x='CENTER';c.align_y='CENTER';c.extrude=.015
  o=b.data.objects.new('q',c);s.collection.objects.link(o);obj(o,B if i==2 else W,0,p,(pi/2,0,0));o.location=(0,-.055,.05)
 render('5',3.19,(0,0,.1),(4,-12,4))
