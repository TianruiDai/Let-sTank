using UnityEngine;

namespace LetsTank
{
    // Stored inside the model prefab. Move the parent mesh or this handle in
    // Prefab Mode. The authoritative sim reads the resulting centre at startup.
    [DisallowMultipleComponent]
    [RequireComponent(typeof(SphereCollider))]
    public sealed class InteractionAnchor : MonoBehaviour
    {
        public string key;
        void OnDrawGizmosSelected()
        {
            Gizmos.color=new Color(.96f,.65f,.17f);
            Gizmos.matrix=transform.localToWorldMatrix;
            Gizmos.DrawWireSphere(Vector3.zero,GetComponent<SphereCollider>().radius);
        }
    }
}
