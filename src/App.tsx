/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Game from './components/Game';

export default function App() {
  return (
    <div className="flex h-screen w-screen flex-col bg-neutral-100 overflow-hidden">
      <Game />
    </div>
  );
}
