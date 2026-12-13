import React from 'react';
import { MedicalGasProvider } from '../context/MedicalGasContext';
import { MedicalGasPanels } from '../components/medicalGas/MedicalGasPanels';

export const MedicalGasPage: React.FC = () => {
  return (
    <MedicalGasProvider>
      <div className="p-6 space-y-6 max-w-7xl mx-auto">
        <MedicalGasPanels />
      </div>
    </MedicalGasProvider>
  );
};

export default MedicalGasPage;
