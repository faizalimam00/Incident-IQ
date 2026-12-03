import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Line } from '@react-three/drei';
import * as THREE from 'three';

const NODE_ANCHORS = [
    [-2.45, 1.2, 0.15],
    [-1.82, -1.62, 0.5],
    [0.1, 2.25, -0.2],
    [2.18, 1.25, 0.35],
    [2.45, -1.1, 0.1],
    [0.55, -2.25, 0.55],
];

function IncidentNode({ anchor, index }) {
    const meshRef = useRef(null);
    const velocity = useRef(new THREE.Vector3());
    const home = useMemo(() => new THREE.Vector3(...anchor), [anchor]);
    const color = index === 3 ? '#d97706' : index === 4 ? '#dc5f45' : '#2f7d70';

    useFrame(({ pointer, clock }, delta) => {
        const mesh = meshRef.current;
        if (!mesh) return;

        const dt = Math.min(delta, 0.032);
        const pointerPosition = new THREE.Vector3(pointer.x * 3.4, pointer.y * 2.7, 0.8);
        const displacement = mesh.position.clone().sub(pointerPosition);
        const distance = Math.max(displacement.length(), 0.35);
        const spring = home.clone().sub(mesh.position).multiplyScalar(5.5);
        const repulsion = displacement.normalize().multiplyScalar(Math.max(0, 2.1 - distance) * 7.5);

        velocity.current.addScaledVector(spring.add(repulsion), dt);
        velocity.current.multiplyScalar(Math.pow(0.935, dt * 60));
        mesh.position.addScaledVector(velocity.current, dt);
        mesh.position.z = home.z + Math.sin(clock.elapsedTime * 1.25 + index) * 0.1;
        mesh.rotation.x += dt * 0.35;
        mesh.rotation.y += dt * 0.5;
    });

    return (
        <mesh ref={meshRef} position={anchor}>
            <octahedronGeometry args={[index === 3 ? 0.2 : 0.14, 0]} />
            <meshStandardMaterial color={color} roughness={0.28} metalness={0.18} />
        </mesh>
    );
}

function IncidentNetwork() {
    const groupRef = useRef(null);
    const coreRef = useRef(null);
    const ringRef = useRef(null);

    useFrame(({ pointer, clock }, delta) => {
        if (!groupRef.current || !coreRef.current || !ringRef.current) return;
        groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, pointer.x * 0.16, 0.045);
        groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, -pointer.y * 0.1, 0.045);
        coreRef.current.rotation.x += delta * 0.18;
        coreRef.current.rotation.y += delta * 0.26;
        coreRef.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 1.7) * 0.018);
        ringRef.current.rotation.z -= delta * 0.22;
    });

    const lines = useMemo(
        () => NODE_ANCHORS.map((anchor) => [[0, 0, 0], anchor]),
        [],
    );

    return (
        <group ref={groupRef}>
            <Float speed={1.25} rotationIntensity={0.14} floatIntensity={0.25}>
                <mesh ref={coreRef}>
                    <icosahedronGeometry args={[0.86, 2]} />
                    <meshPhysicalMaterial
                        color="#1c5a51"
                        roughness={0.18}
                        metalness={0.24}
                        clearcoat={0.85}
                        clearcoatRoughness={0.18}
                    />
                </mesh>
                <mesh scale={1.08}>
                    <icosahedronGeometry args={[0.86, 1]} />
                    <meshBasicMaterial color="#6fb8a9" wireframe transparent opacity={0.36} />
                </mesh>
            </Float>

            <group ref={ringRef} rotation={[1.18, 0.08, 0]}>
                <mesh>
                    <torusGeometry args={[1.4, 0.012, 8, 96]} />
                    <meshBasicMaterial color="#b68a43" transparent opacity={0.5} />
                </mesh>
            </group>
            <mesh rotation={[0.32, 0.85, 0.2]}>
                <torusGeometry args={[1.72, 0.008, 8, 96]} />
                <meshBasicMaterial color="#356d64" transparent opacity={0.28} />
            </mesh>

            {lines.map((points, index) => (
                <Line
                    key={`line-${index}`}
                    points={points}
                    color={index === 3 ? '#c29143' : '#62998f'}
                    lineWidth={0.65}
                    transparent
                    opacity={0.38}
                />
            ))}
            {NODE_ANCHORS.map((anchor, index) => (
                <IncidentNode key={`node-${index}`} anchor={anchor} index={index} />
            ))}
        </group>
    );
}

export default function InteractiveHeroScene() {
    return (
        <Canvas
            camera={{ position: [0, 0, 7.2], fov: 42 }}
            dpr={[1, 1.5]}
            gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        >
            <ambientLight intensity={1.45} />
            <directionalLight position={[4, 5, 5]} intensity={2.4} color="#effffb" />
            <pointLight position={[-4, -2, 3]} intensity={1.5} color="#d6b579" />
            <IncidentNetwork />
        </Canvas>
    );
}
