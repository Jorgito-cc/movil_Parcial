import React, { useMemo } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Dimensions } from 'react-native';
import MapView, { Marker, Callout, PROVIDER_GOOGLE } from 'react-native-maps';
import { useQuery } from '@apollo/client/react';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, BorderRadius } from '../../../core/config/theme';
import { LISTAR_OFERTAS } from '../../../data/datasources/graphql/queries';

const { width } = Dimensions.get('window');

// Santa Cruz de la Sierra center
const SANTA_CRUZ_CENTER = {
  latitude: -17.7833,
  longitude: -63.1821,
  latitudeDelta: 0.08,
  longitudeDelta: 0.08,
};

// Deterministic pseudo-random fallback based on entity ID
const hashCode = (str: string): number => {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return hash;
};

const getFallbackCoords = (id: string) => {
  const h = Math.abs(hashCode(id));
  const latOffset = ((h % 1000) / 1000) * 0.06 - 0.03;
  const lngOffset = (((h >> 10) % 1000) / 1000) * 0.06 - 0.03;
  return {
    latitude: SANTA_CRUZ_CENTER.latitude + latOffset,
    longitude: SANTA_CRUZ_CENTER.longitude + lngOffset,
  };
};

const getModalidadColor = (modalidad: string) => {
  const mod = modalidad?.toLowerCase() || '';
  if (mod.includes('remot')) return '#059669';
  if (mod.includes('presenc')) return '#5B4BDB';
  return '#D97706';
};

export default function JobMapScreen() {
  const { data, loading, error } = useQuery<any>(LISTAR_OFERTAS, {
    context: { clientName: 'springboot' },
  });

  const ofertas = useMemo(() => {
    if (!data?.listarOfertas) return [];
    return data.listarOfertas
      .filter((o: any) => o.estado?.toLowerCase() !== 'inactivo')
      .map((oferta: any) => {
        const empresa = oferta.reclutador?.empresa;
        const hasCoords = empresa?.latitud != null && empresa?.longitud != null;
        const coords = hasCoords
          ? { latitude: empresa.latitud, longitude: empresa.longitud }
          : getFallbackCoords(oferta.id);
        return {
          ...oferta,
          coords,
          hasRealCoords: hasCoords,
          empresaNombre: empresa?.nombre_comercial || 'Empresa',
          empresaDireccion: empresa?.direccion || 'Dirección no disponible',
        };
      });
  }, [data]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Cargando mapa de empleos...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="cloud-offline-outline" size={48} color={Colors.textSecondary} />
        <Text style={styles.errorText}>Error al cargar ofertas</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Stats bar */}
      <View style={styles.statsBar}>
        <View style={styles.statChip}>
          <Ionicons name="briefcase" size={14} color={Colors.primary} />
          <Text style={styles.statText}>{ofertas.length} empleos</Text>
        </View>
        <View style={styles.statChip}>
          <Ionicons name="location" size={14} color="#059669" />
          <Text style={styles.statText}>Santa Cruz</Text>
        </View>
      </View>

      {/* Map */}
      <MapView
        style={styles.map}
        initialRegion={SANTA_CRUZ_CENTER}
        showsUserLocation={true}
        showsMyLocationButton={true}
        toolbarEnabled={false}
      >
        {ofertas.map((oferta: any) => (
          <Marker
            key={oferta.id}
            coordinate={oferta.coords}
            pinColor={getModalidadColor(oferta.modalidad_trabajo)}
          >
            <Callout style={styles.callout}>
              <View style={styles.calloutContent}>
                <Text style={styles.calloutCompany}>{oferta.empresaNombre}</Text>
                <Text style={styles.calloutTitle} numberOfLines={2}>{oferta.titulo}</Text>
                <View style={styles.calloutDetails}>
                  <View style={styles.calloutDetail}>
                    <Ionicons name="cash-outline" size={12} color={Colors.primary} />
                    <Text style={styles.calloutDetailText}>
                      {oferta.sueldo ? `Bs. ${oferta.sueldo.toLocaleString()}` : 'A convenir'}
                    </Text>
                  </View>
                  <View style={styles.calloutDetail}>
                    <Ionicons name="business-outline" size={12} color={Colors.textSecondary} />
                    <Text style={styles.calloutDetailText}>{oferta.modalidad_trabajo || '-'}</Text>
                  </View>
                </View>
                <Text style={styles.calloutAddress} numberOfLines={1}>{oferta.empresaDireccion}</Text>
                {!oferta.hasRealCoords && (
                  <Text style={styles.calloutApprox}>📍 Ubicación aproximada</Text>
                )}
              </View>
            </Callout>
          </Marker>
        ))}
      </MapView>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#5B4BDB' }]} />
          <Text style={styles.legendText}>Presencial</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#059669' }]} />
          <Text style={styles.legendText}>Remoto</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#D97706' }]} />
          <Text style={styles.legendText}>Híbrido</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    backgroundColor: Colors.background,
  },
  loadingText: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  errorText: {
    fontSize: FontSize.md,
    color: Colors.textSecondary,
    marginTop: 8,
  },
  statsBar: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  statChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: Colors.primaryFaded,
    borderRadius: 20,
  },
  statText: {
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  map: {
    flex: 1,
  },
  callout: {
    width: 220,
  },
  calloutContent: {
    padding: 4,
  },
  calloutCompany: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.primary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  calloutTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  calloutDetails: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 4,
  },
  calloutDetail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  calloutDetailText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  calloutAddress: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 4,
    fontStyle: 'italic',
  },
  calloutApprox: {
    fontSize: 9,
    color: '#D97706',
    marginTop: 3,
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 10,
    paddingHorizontal: Spacing.md,
    backgroundColor: Colors.card,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
});
