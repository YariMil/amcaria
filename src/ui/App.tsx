import { Route, Routes } from 'react-router'
import TitleScreen from './screens/TitleScreen.tsx'

/**
 * Top-level route table. Each game screen from the plan (Section 12) gets a
 * route here as it is built; for now only the title screen exists.
 */
function App() {
  return (
    <Routes>
      <Route path="/" element={<TitleScreen />} />
    </Routes>
  )
}

export default App
