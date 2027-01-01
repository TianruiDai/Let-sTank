using System.Collections.Generic;
using UnityEngine;

namespace LetsTank
{
    public static class Art
    {
        static readonly Dictionary<string,GameObject> models = new Dictionary<string,GameObject>();
        static readonly Dictionary<Color32,Material> paints = new Dictionary<Color32,Material>();

        public static GameObject Spawn(string pack,string node,Transform parent)
        {
            if (!models.TryGetValue(pack,out var source) || !source)
            {
                source = Resources.Load<GameObject>("Overrides/"+pack) ?? Resources.Load<GameObject>("Stock/"+pack);
                if (!source) return null;
                models[pack] = source;
            }
            if (!string.IsNullOrEmpty(node))
            {
                var found = Find(source.transform,node);
                // Earlier team prefabs may only contain the original eight props.
                if (!found)
                {
                    var stock=Resources.Load<GameObject>("Stock/"+pack);
                    if (stock && stock!=source) found=Find(stock.transform,node);
                    if (!found) return null;
                }
                source = found.gameObject;
            }
            var instance = Object.Instantiate(source,parent,false);
            instance.name = node ?? pack;
            return instance;
        }

        public static Transform Find(Transform root,string name)
        {
            if (!root || root.name==name) return root;
            foreach (Transform child in root)
            {
                var result=Find(child,name);
                if (result) return result;
            }
            return null;
        }

        public static Material Paint(Color color)
        {
            Color32 id = color;
            if (paints.TryGetValue(id,out var paint) && paint) return paint;
            var template=Resources.Load<Material>("TankSurface");
            paint=template ? new Material(template) : new Material(Shader.Find("Universal Render Pipeline/Lit"));
            paint.color=color;
            paint.enableInstancing=true;
            paint.SetFloat("_Smoothness",.22f);
            paints[id]=paint;
            return paint;
        }

        public static Transform Group(string name,Transform parent)
        {
            var t=new GameObject(name).transform;
            t.SetParent(parent,false);
            return t;
        }

        public static Transform Shape(Transform parent,PrimitiveType type,Vector3 pos,Vector3 size,Color color)
        {
            var go=GameObject.CreatePrimitive(type);
            var col=go.GetComponent<Collider>();
            if (col) { col.enabled=false; Object.Destroy(col); }
            go.transform.SetParent(parent,false);
            go.transform.localPosition=pos;
            go.transform.localScale=size;
            go.GetComponent<Renderer>().sharedMaterial=Paint(color);
            return go.transform;
        }

        public static GameObject Item(string id,Transform parent)
        {
            var alt=Resources.Load<GameObject>("Overrides/Items/"+id);
            if (alt) return Object.Instantiate(alt,parent,false);
            int gun=System.Array.IndexOf(Sim.Guns,id);
            if (gun>=0)
            {
                var g=Spawn("guns",new[]{"M1911","Thompson","Scout","Eagle"}[gun],parent);
                if (g) { g.transform.localPosition=Vector3.zero; return g; }
            }
            else if (!string.IsNullOrEmpty(id))
            {
                // The library is arranged on a display rack. Grip offsets are
                // authored in the children, so place the root at the socket.
                var item=Spawn("items",id,parent);
                if (item) { item.transform.localPosition=Vector3.zero; return item; }
            }
            var root=Group(id,parent);
            var metal=new Color(.29f,.34f,.40f);
            var bronze=new Color(.91f,.61f,.25f);
            var mint=new Color(.38f,.72f,.62f);
            if (id=="AP" || id=="HE")
            {
                Shape(root,PrimitiveType.Cylinder,Vector3.zero,new Vector3(.105f,.187f,.105f),bronze);
                Shape(root,PrimitiveType.Cylinder,Vector3.down*.187f,new Vector3(.121f,.007f,.121f),metal);
                Shape(root,PrimitiveType.Capsule,Vector3.up*.20f,new Vector3(.092f,.112f,.092f),
                    id=="AP"?metal:new Color(.78f,.23f,.21f));
            }
            else if (id=="wrench")
            {
                Shape(root,PrimitiveType.Cube,Vector3.zero,new Vector3(.034f,.28f,.022f),metal);
                Shape(root,PrimitiveType.Cylinder,.14f*Vector3.up,new Vector3(.115f,.016f,.115f),metal).localEulerAngles=Vector3.right*90;
                foreach (int sign in new[]{1,-1})
                    Shape(root,PrimitiveType.Cube,new Vector3(sign*.037f,.19f,0),new Vector3(.023f,.069f,.028f),metal);
            }
            else if (id=="knife")
            {
                Shape(root,PrimitiveType.Cube,Vector3.zero,new Vector3(.034f,.033f,.14f),mint);
                Shape(root,PrimitiveType.Cube,Vector3.forward*.07f,new Vector3(.018f,.084f,.02f),bronze);
                var blade=Shape(root,PrimitiveType.Cube,Vector3.forward*.168f,new Vector3(.011f,.045f,.20f),new Color(1,.65f,.75f));
                blade.localEulerAngles=Vector3.right*4;
            }
            else
            {
                Shape(root,PrimitiveType.Cube,Vector3.down*.127f,new Vector3(.23f,.3f,.13f),new Color(.36f,.45f,.27f));
                Shape(root,PrimitiveType.Cube,Vector3.up*.055f,new Vector3(.17f,.024f,.04f),metal);
                foreach (int sign in new[]{1,-1})
                    Shape(root,PrimitiveType.Cube,new Vector3(.075f*sign,.032f,0),new Vector3(.018f,.044f,.04f),metal);
            }
            return root.gameObject;
        }
    }
}
