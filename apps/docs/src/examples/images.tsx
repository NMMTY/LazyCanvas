"use client";

import { Scene, Image } from "@nmmty/adapter-react";

export default function ImagesExample() {
    return (
        <Scene width={360} height={360}>
            <Image
                src="/example/d34d1bbed57321667bdcdffe3044c33f.jpg"
                size={{width: 360, height: 360}}
                position={{x: 180, y: 180}}
            />
        </Scene>
    );
}