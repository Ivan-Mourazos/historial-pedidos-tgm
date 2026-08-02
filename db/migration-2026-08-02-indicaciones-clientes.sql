-- Indicaciones generales visibles en la ficha de cada cliente.
IF COL_LENGTH('historico.clientes', 'indicaciones') IS NULL
BEGIN
    ALTER TABLE historico.clientes ADD indicaciones NVARCHAR(MAX) NULL;
END;
GO
