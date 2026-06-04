// frontend/src/components/dashboard/StatsCard.tsx
import React from 'react';
import { TrendingUp, TrendingDown } from 'lucide-react';

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: number;
  color?: 'blue' | 'green' | 'red' | 'purple' | 'yellow';
  subtitle?: string;
}

const StatsCard: React.FC<StatsCardProps> = ({
  title,
  value,
  icon,
  trend,
  color = 'blue',
  subtitle
}) => {
  const colorClasses = {
    blue: {
      bg: 'bg-blue-50',
      text: 'text-blue-600',
      icon: 'bg-blue-600',
      trend: 'text-blue-600'
    },
    green: {
      bg: 'bg-green-50',
      text: 'text-green-600',
      icon: 'bg-green-600',
      trend: 'text-green-600'
    },
    red: {
      bg: 'bg-red-50',
      text: 'text-red-600',
      icon: 'bg-red-600',
      trend: 'text-red-600'
    },
    purple: {
      bg: 'bg-purple-50',
      text: 'text-purple-600',
      icon: 'bg-purple-600',
      trend: 'text-purple-600'
    },
    yellow: {
      bg: 'bg-yellow-50',
      text: 'text-yellow-600',
      icon: 'bg-yellow-600',
      trend: 'text-yellow-600'
    }
  };

  const colors = colorClasses[color];

  return (
    <div className="bg-white rounded-xl shadow-lg p-6 hover:shadow-xl transition">
      <div className="flex items-start justify-between">
        <div className={`p-3 rounded-lg ${colors.bg}`}>
          <div className={colors.text}>{icon}</div>
        </div>
        {trend !== undefined && (
          <div className={`flex items-center space-x-1 text-sm ${
            trend >= 0 ? colors.trend : 'text-red-600'
          }`}>
            {trend >= 0 ? (
              <TrendingUp className="w-4 h-4" />
            ) : (
              <TrendingDown className="w-4 h-4" />
            )}
            <span className="font-medium">{Math.abs(trend)}%</span>
          </div>
        )}
      </div>

      <div className="mt-4">
        <h3 className="text-sm font-medium text-gray-600">{title}</h3>
        <div className="mt-1 flex items-baseline">
          <p className="text-3xl font-bold text-gray-900">{value}</p>
          {subtitle && (
            <p className="ml-2 text-sm text-gray-500">{subtitle}</p>
          )}
        </div>
      </div>

      {/* Trend indicator line */}
      <div className="mt-4 h-1 w-full bg-gray-100 rounded-full overflow-hidden">
        {trend !== undefined && (
          <div
            className={`h-full rounded-full transition-all ${
              trend >= 0 ? 'bg-green-500' : 'bg-red-500'
            }`}
            style={{ width: `${Math.min(Math.abs(trend) * 2, 100)}%` }}
          />
        )}
      </div>
    </div>
  );
};

export default StatsCard;